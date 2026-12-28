const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const ApiError = require('../utils/ApiError');
const WebsiteAchiever = require('../models/WebsiteAchiever');
const WebsiteReview = require('../models/WebsiteReview');
const WebsiteTeacher = require('../models/WebsiteTeacher');

const PHOTO_DIR = path.join(__dirname, '../../uploads/website');
const PHOTO_URL = '/uploads/website/';
/** Photos cropped from the academy brochure, copied to uploads by `seedBrochurePhoto`. */
const BROCHURE_DIR = path.join(__dirname, '../assets/website');
/** Stored photo paths, for request validation. */
const PHOTO_SRC = /^\/uploads\/website\/[0-9a-f-]{36}\.(jpg|jpeg|png|gif|webp)$/;

const photoFile = (url) => path.join(PHOTO_DIR, path.basename(url));
const isUsed = async (filter) =>
  (await Promise.all([WebsiteAchiever, WebsiteReview, WebsiteTeacher].map((model) => model.exists(filter)))).some(Boolean);

async function store(buffer, ext) {
  await fs.promises.mkdir(PHOTO_DIR, { recursive: true });
  const name = `${crypto.randomUUID()}${ext}`;
  await fs.promises.writeFile(path.join(PHOTO_DIR, name), buffer);
  return `${PHOTO_URL}${name}`;
}

/** Store one uploaded photo of an achiever, parent or teacher. */
async function savePhoto(file) {
  if (!file) throw new ApiError(400, 'Choose a photo to upload');
  return { path: await store(file.buffer, file.safeType.ext) };
}

/** Delete a photo file that no achiever, review or teacher uses any more. */
async function removeUnusedPhoto(photo) {
  if (!photo || (await isUsed({ photo }))) return;
  await fs.promises.rm(photoFile(photo), { force: true }).catch(() => {});
}

/** File of a photo for website visitors, only while something visible uses it. */
async function getPublicPhotoPath(name) {
  const photo = `${PHOTO_URL}${name}`;
  const file = photoFile(photo);
  if (!PHOTO_SRC.test(photo) || !(await isUsed({ photo, visible: true })) || !fs.existsSync(file)) {
    throw new ApiError(404, 'Photo not found');
  }
  return file;
}

/** Copies the brochure photo "<group>-<name>.webp" to uploads. Empty when the brochure has none. */
async function seedBrochurePhoto(group, name) {
  const slug = `${group}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const file = path.join(BROCHURE_DIR, `${slug}.webp`);
  return fs.existsSync(file) ? store(await fs.promises.readFile(file), '.webp') : '';
}

module.exports = { PHOTO_SRC, savePhoto, removeUnusedPhoto, getPublicPhotoPath, seedBrochurePhoto };
