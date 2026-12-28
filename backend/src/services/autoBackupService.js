/**
 * Automatic daily backup: one full copy (database + uploads) per school day, saved in the
 * backup folder set on the Database Backup page. The newest AUTO_BACKUP_KEEP copies are kept.
 *
 * The status is stored on disk, not in MongoDB, so a restore never changes it.
 */
const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { todayYmd, minutesSinceMidnight } = require('../utils/schoolDay');
const backupService = require('./backupService');
const backupSettings = require('./backupSettings');
const { createNotificationForUser } = require('./realtime/realtimeService');

const FILE_NAME = /^auto-backup_\d{4}-\d{2}-\d{2}_\d{6}\.ndjson\.gz$/;
const STATUS_FILE = 'auto-backup-status.json';

const isEnabled = () => String(process.env.AUTO_BACKUP_ENABLED || 'true').toLowerCase() !== 'false';
const keepCount = () => Math.max(1, Math.floor(Number(process.env.AUTO_BACKUP_KEEP)) || 14);

/** "HH:MM" (24h, school timezone) from which today's backup is made. */
function backupTime() {
  const m = String(process.env.AUTO_BACKUP_TIME || '02:00').trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  const [hour, minute] = m ? [Number(m[1]), Number(m[2])] : [2, 0];
  return { minutes: hour * 60 + minute, label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}` };
}

const statusPath = () => path.join(backupSettings.DEFAULT_FALLBACK_DIR, STATUS_FILE);

/** { lastSuccess: {day, at, fileName, bytes, folder, records, files}, problem: {at, message}, notifiedDay } */
async function readStatus() {
  try {
    return JSON.parse(await fs.promises.readFile(statusPath(), 'utf8')) || {};
  } catch {
    return {};
  }
}

async function writeStatus(status) {
  await fs.promises.mkdir(path.dirname(statusPath()), { recursive: true });
  const tmp = `${statusPath()}.tmp`;
  await fs.promises.writeFile(tmp, JSON.stringify(status, null, 2));
  await fs.promises.rename(tmp, statusPath());
}

/** The chosen backup folder, or the server's own folder when that one cannot be used (e.g. drive removed). */
async function pickFolder() {
  const chosen = backupSettings.resolveWorkingDir();
  const own = backupSettings.DEFAULT_FALLBACK_DIR;
  try {
    await fs.promises.mkdir(chosen, { recursive: true });
    await fs.promises.access(chosen, fs.constants.W_OK);
    return { folder: chosen };
  } catch (err) {
    if (chosen === own) throw err;
    await fs.promises.mkdir(own, { recursive: true });
    return { folder: own, problem: `The backup folder ${chosen} could not be used, so the copy was saved in ${own}.` };
  }
}

async function listCopies() {
  const copies = [];
  for (const folder of new Set([backupSettings.resolveWorkingDir(), backupSettings.DEFAULT_FALLBACK_DIR])) {
    const names = (await fs.promises.readdir(folder).catch(() => [])).filter((n) => FILE_NAME.test(n));
    for (const name of names) {
      const stat = await fs.promises.stat(path.join(folder, name)).catch(() => null);
      if (stat) copies.push({ name, bytes: stat.size, createdAt: stat.mtime.toISOString(), folder });
    }
  }
  return copies.sort((a, b) => b.name.localeCompare(a.name));
}

async function removeOldCopies(folder) {
  const names = (await fs.promises.readdir(folder)).filter((n) => FILE_NAME.test(n)).sort();
  for (const name of names.slice(0, -keepCount())) await fs.promises.unlink(path.join(folder, name)).catch(() => {});
}

/** Tells the main admin, who is the only one that can open the backup page. */
async function notifyProblem(message) {
  const admin = await User.findOne({ isSystemAdmin: true }).select('_id').lean();
  if (!admin) return;
  await createNotificationForUser(admin._id, {
    type: 'backup_problem',
    title: 'Automatic backup needs attention',
    body: message,
    path: '/backup',
    moduleKey: 'backup',
  });
}

/** Makes today's backup. A failed one is tried again on the next check. */
async function runBackup() {
  const day = todayYmd();
  const status = await readStatus();
  let problem = null;
  try {
    const target = await pickFolder();
    const fileName = backupService.backupFileName('auto-backup');
    const saved = await backupService.saveBackupTo(path.join(target.folder, fileName));
    status.lastSuccess = {
      day,
      at: new Date().toISOString(),
      fileName,
      bytes: saved.bytes,
      folder: target.folder,
      records: saved.totalDocs,
      files: saved.files,
    };
    problem = target.problem || null;
    console.log(`[auto-backup] saved ${fileName} in ${target.folder} (${saved.totalDocs} records, ${saved.files} files)`);
    await removeOldCopies(target.folder);
  } catch (err) {
    if (err.statusCode === 409) return; // a manual backup or restore is running
    console.error('[auto-backup] failed:', err?.message || err);
    problem = `Today's backup could not be made: ${err.message}`;
  }
  status.problem = problem ? { at: new Date().toISOString(), message: problem } : null;
  const notify = Boolean(problem) && status.notifiedDay !== day;
  if (notify) status.notifiedDay = day;
  await writeStatus(status);
  if (notify) await notifyProblem(problem);
}

let checking = false;

/** Called every few minutes, so a server that was off at the backup time catches up after it starts. */
async function runIfDue() {
  if (!isEnabled() || checking) return;
  checking = true;
  try {
    if (minutesSinceMidnight(new Date()) < backupTime().minutes) return;
    if ((await readStatus()).lastSuccess?.day === todayYmd()) return;
    await runBackup();
  } finally {
    checking = false;
  }
}

async function getOverview() {
  const { lastSuccess, problem } = await readStatus();
  return {
    enabled: isEnabled(),
    time: backupTime().label,
    keep: keepCount(),
    lastSuccess: lastSuccess || null,
    problem: problem || null,
    copies: (await listCopies()).map(({ folder, ...copy }) => copy),
  };
}

/** Full path of one automatic copy, for download. */
async function getCopyPath(name) {
  const copy = FILE_NAME.test(name) && (await listCopies()).find((c) => c.name === name);
  if (!copy) throw new ApiError(404, 'This backup is no longer on the server');
  return path.join(copy.folder, copy.name);
}

module.exports = { runIfDue, getOverview, getCopyPath };
