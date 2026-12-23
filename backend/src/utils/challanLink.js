const crypto = require('crypto');

/**
 * Short signed links that let a parent open their child's fee challan without logging in
 * (sent in the WhatsApp fee reminder). Token = <studentId>.<expiry base36>.<signature>.
 * Read-only: the link can only show the current unpaid challan for that one student.
 */
function linkKey() {
  const base =
    process.env.JWT_ACCESS_SECRET || process.env.FIELD_ENCRYPTION_KEY || 'dev-access-secret-change-in-prod-32chars';
  return crypto.createHmac('sha256', String(base)).update('fee-challan-share-link-v1').digest();
}

function sign(body) {
  return crypto.createHmac('sha256', linkKey()).update(body).digest('base64url').slice(0, 22);
}

function createChallanLinkToken(studentId, days = 7) {
  const sid = String(studentId);
  if (!/^[a-f0-9]{24}$/i.test(sid)) throw new Error('Invalid student id');
  const exp = Math.floor(Date.now() / 1000) + Math.round(days * 86400);
  const body = `${sid}.${exp.toString(36)}`;
  return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp * 1000) };
}

/** Returns { studentId } when the token is valid and not expired, otherwise null. */
function verifyChallanLinkToken(token) {
  const m = /^([a-f0-9]{24})\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})$/.exec(String(token || ''));
  if (!m) return null;
  const body = `${m[1]}.${m[2]}`;
  const expected = Buffer.from(sign(body));
  const got = Buffer.from(m[3]);
  if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) return null;
  if (parseInt(m[2], 36) * 1000 < Date.now()) return { expired: true };
  return { studentId: m[1] };
}

module.exports = { createChallanLinkToken, verifyChallanLinkToken };
