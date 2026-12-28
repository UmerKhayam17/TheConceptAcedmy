const ApiError = require('../utils/ApiError');
const WebsiteInquiry = require('../models/WebsiteInquiry');
const { emitModuleSync, notifyByAccess } = require('./realtime/realtimeService');

const MODULE_KEY = 'inquiry';
const RESOURCE = 'websiteInquiries';

const sync = (action, id) => emitModuleSync(MODULE_KEY, RESOURCE, action, { id: String(id) });

/** Tell everyone who may see inquiries. The visitor's form must not fail because of this. */
async function notifyStaff(inquiry) {
  const admission = inquiry.kind === 'admission';
  try {
    await notifyByAccess(
      { moduleKey: MODULE_KEY, moduleAction: 'view' },
      {
        type: 'website_inquiry',
        title: admission ? 'New admission application' : 'New website message',
        body: admission ? `${inquiry.name} applied for ${inquiry.program}.` : `${inquiry.name}: ${inquiry.subject}`,
        path: '/inquiries',
        moduleKey: MODULE_KEY,
        resource: RESOURCE,
        resourceId: String(inquiry._id),
      }
    );
  } catch (err) {
    console.error('[inquiry] notification failed:', err.message);
  }
}

async function submit(kind, data) {
  const inquiry = await WebsiteInquiry.create({ ...data, kind });
  sync('created', inquiry._id);
  void notifyStaff(inquiry);
}

const list = () => WebsiteInquiry.find().sort({ createdAt: -1 }).populate('handledBy', 'name').lean();

const countNew = () => WebsiteInquiry.countDocuments({ status: 'new' });

async function setStatus(id, status, userId) {
  const handled = status === 'new' ? { $unset: { handledBy: 1, handledAt: 1 } } : { handledBy: userId, handledAt: new Date() };
  const inquiry = await WebsiteInquiry.findByIdAndUpdate(id, { status, ...handled }, { new: true }).populate('handledBy', 'name');
  if (!inquiry) throw new ApiError(404, 'This inquiry no longer exists');
  sync('updated', id);
  return inquiry;
}

async function remove(id) {
  const inquiry = await WebsiteInquiry.findByIdAndDelete(id);
  if (!inquiry) throw new ApiError(404, 'This inquiry no longer exists');
  sync('deleted', id);
}

module.exports = { submit, list, countNew, setStatus, remove };
