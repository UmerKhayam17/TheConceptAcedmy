const catchAsync = require('../utils/catchAsync');
const reviewService = require('../services/websiteReviewService');
const photoService = require('../services/websitePhotoService');

const publicList = catchAsync(async (_req, res) => {
  res.json({ success: true, data: await reviewService.listPublic() });
});

const list = catchAsync(async (_req, res) => {
  res.json({ success: true, data: await reviewService.list() });
});

const create = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await reviewService.create(req.body) });
});

const update = catchAsync(async (req, res) => {
  res.json({ success: true, data: await reviewService.update(req.params.id, req.body) });
});

const remove = catchAsync(async (req, res) => {
  await reviewService.remove(req.params.id);
  res.json({ success: true, data: { deleted: true } });
});

const uploadPhoto = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await photoService.savePhoto(req.file) });
});

module.exports = { publicList, list, uploadPhoto, create, update, remove };
