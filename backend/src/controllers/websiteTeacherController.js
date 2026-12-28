const catchAsync = require('../utils/catchAsync');
const teacherService = require('../services/websiteTeacherService');
const photoService = require('../services/websitePhotoService');

const publicList = catchAsync(async (_req, res) => {
  res.json({ success: true, data: await teacherService.listPublic() });
});

const list = catchAsync(async (_req, res) => {
  res.json({ success: true, data: await teacherService.list() });
});

const create = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await teacherService.create(req.body) });
});

const update = catchAsync(async (req, res) => {
  res.json({ success: true, data: await teacherService.update(req.params.id, req.body) });
});

const swap = catchAsync(async (req, res) => {
  await teacherService.swap(req.body.first, req.body.second);
  res.json({ success: true, data: { moved: true } });
});

const remove = catchAsync(async (req, res) => {
  await teacherService.remove(req.params.id);
  res.json({ success: true, data: { deleted: true } });
});

const uploadPhoto = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await photoService.savePhoto(req.file) });
});

module.exports = { publicList, list, uploadPhoto, create, update, swap, remove };
