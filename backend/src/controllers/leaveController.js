const catchAsync = require('../utils/catchAsync');
const svc = require('../services/leaveService');
const { setUploadSecurityHeaders } = require('../utils/uploadSafety');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.list = catchAsync(async (req, res) => ok(res, await svc.listRequests(req)));

exports.create = catchAsync(async (req, res) => ok(res, await svc.createRequest(req, req.body, req.file), 201));

exports.approve = catchAsync(async (req, res) => ok(res, await svc.approve(req, req.params.id, req.body.note)));

exports.reject = catchAsync(async (req, res) => ok(res, await svc.reject(req, req.params.id, req.body.note)));

exports.answerMany = catchAsync(async (req, res) => ok(res, await svc.answerMany(req, req.body)));

exports.cancel = catchAsync(async (req, res) => ok(res, await svc.cancel(req, req.params.id, req.body.note)));

exports.attachment = catchAsync(async (req, res, next) => {
  const file = await svc.attachmentPath(req, req.params.id);
  setUploadSecurityHeaders(res, file);
  res.sendFile(file, { cacheControl: false, headers: { 'Cache-Control': 'private, no-store' } }, (err) => {
    if (err && !res.headersSent) next(err);
  });
});
