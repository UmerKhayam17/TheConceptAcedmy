const catchAsync = require('../utils/catchAsync');
const svc = require('../services/appointmentService');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.teachers = catchAsync(async (req, res) => {
  ok(res, await svc.listTeachersForParent(req, req.query.student));
});

exports.slots = catchAsync(async (req, res) => {
  ok(res, await svc.slotsForParent(req, req.query.teacher, req.query.date));
});

exports.getAvailability = catchAsync(async (req, res) => {
  ok(res, await svc.getAvailability(req, req.query.teacher));
});

exports.saveAvailability = catchAsync(async (req, res) => {
  ok(res, await svc.saveAvailability(req, req.body));
});

exports.myMeetingPlan = catchAsync(async (req, res) => {
  ok(res, await svc.myMeetingPlan(req, req.query.teacher));
});

exports.summary = catchAsync(async (req, res) => {
  ok(res, await svc.summary(req));
});

exports.list = catchAsync(async (req, res) => {
  ok(res, await svc.listAppointments(req, req.query));
});

exports.create = catchAsync(async (req, res) => {
  ok(res, await svc.createAppointment(req, req.body), 201);
});

exports.approve = catchAsync(async (req, res) => {
  ok(res, await svc.respond(req, req.params.id, 'approve', req.body?.note));
});

exports.reject = catchAsync(async (req, res) => {
  ok(res, await svc.respond(req, req.params.id, 'reject', req.body?.note));
});

exports.cancel = catchAsync(async (req, res) => {
  ok(res, await svc.cancelAppointment(req, req.params.id, req.body?.reason));
});

exports.reschedule = catchAsync(async (req, res) => {
  ok(res, await svc.rescheduleAppointment(req, req.params.id, req.body || {}));
});

exports.complete = catchAsync(async (req, res) => {
  ok(res, await svc.completeAppointment(req, req.params.id, req.body?.note));
});
