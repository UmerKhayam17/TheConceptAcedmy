const catchAsync = require('../utils/catchAsync');
const blogService = require('../services/blogService');
const rt = require('../services/realtime/academyRealtime');
const { setUploadSecurityHeaders } = require('../utils/uploadSafety');

const list = catchAsync(async (_req, res) => {
  res.json({ success: true, data: await blogService.listPosts() });
});

const getOne = catchAsync(async (req, res) => {
  res.json({ success: true, data: await blogService.getPost(req.params.id) });
});

const uploadImage = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await blogService.saveImage(req.file) });
});

const create = catchAsync(async (req, res) => {
  const post = await blogService.createPost(req.body, req.user._id);
  rt.blogCrud('created', post._id);
  res.status(201).json({ success: true, data: post });
});

const update = catchAsync(async (req, res) => {
  const post = await blogService.updatePost(req.params.id, req.body, req.user._id);
  rt.blogCrud('updated', post._id);
  res.json({ success: true, data: post });
});

const remove = catchAsync(async (req, res) => {
  await blogService.deletePost(req.params.id);
  rt.blogCrud('deleted', req.params.id);
  res.json({ success: true, data: { deleted: true } });
});

// ── Public website (no login, published posts only) ──────────────

const publicList = catchAsync(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(24, Math.max(1, parseInt(req.query.limit, 10) || 9));
  res.json({ success: true, data: await blogService.listPublished({ page, limit }) });
});

const publicOne = catchAsync(async (req, res) => {
  res.json({ success: true, data: await blogService.getPublished(req.params.slug) });
});

const publicImage = catchAsync(async (req, res, next) => {
  const file = await blogService.getPublishedImagePath(req.params.slug, req.params.name);
  setUploadSecurityHeaders(res, file);
  res.sendFile(file, { maxAge: '1h' }, (err) => {
    if (err && !res.headersSent) next(err);
  });
});

module.exports = { list, getOne, uploadImage, create, update, remove, publicList, publicOne, publicImage };
