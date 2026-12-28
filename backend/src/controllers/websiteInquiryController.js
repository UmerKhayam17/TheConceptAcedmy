const catchAsync = require('../utils/catchAsync');
const inquiryService = require('../services/websiteInquiryService');

/** Public form. `website` is a hidden field only bots fill in: answer normally, save nothing. */
const submit = (kind) =>
  catchAsync(async (req, res) => {
    const { website, ...data } = req.body;
    if (!website) await inquiryService.submit(kind, data);
    res.status(201).json({ success: true, data: { received: true } });
  });

const list = catchAsync(async (_req, res) => {
  res.json({ success: true, data: await inquiryService.list() });
});

const countNew = catchAsync(async (_req, res) => {
  res.json({ success: true, data: { count: await inquiryService.countNew() } });
});

const setStatus = catchAsync(async (req, res) => {
  res.json({ success: true, data: await inquiryService.setStatus(req.params.id, req.body.status, req.user._id) });
});

const remove = catchAsync(async (req, res) => {
  await inquiryService.remove(req.params.id);
  res.json({ success: true, data: { deleted: true } });
});

module.exports = { submit, list, countNew, setStatus, remove };
