const JobRun = require('../models/JobRun');

/** Runs a one-time data setup. Never runs again after it succeeded, so later admin changes stay. */
async function runOnce(key, work) {
  if (await JobRun.exists({ key, status: 'done' })) return;
  await work();
  await JobRun.findOneAndUpdate({ key }, { $set: { status: 'done', trigger: 'seed', finishedAt: new Date() } }, { upsert: true });
}

module.exports = runOnce;
