const catchAsync = require('../utils/catchAsync');
const photoService = require('../services/websitePhotoService');
const { setUploadSecurityHeaders } = require('../utils/uploadSafety');

/** Photo of a visible achiever, review or teacher, for website visitors (no login). */
const publicPhoto = catchAsync(async (req, res, next) => {
  const file = await photoService.getPublicPhotoPath(req.params.name);
  setUploadSecurityHeaders(res, file);
  res.sendFile(file, { maxAge: '1h' }, (err) => {
    if (err && !res.headersSent) next(err);
  });
});

module.exports = { publicPhoto };
