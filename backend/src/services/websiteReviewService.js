const ApiError = require('../utils/ApiError');
const WebsiteReview = require('../models/WebsiteReview');
const runOnce = require('../utils/runOnce');
const { removeUnusedPhoto, seedBrochurePhoto } = require('./websitePhotoService');
const { syncResource } = require('./realtime/realtimeService');

/** Reviews printed in the academy brochure, in display order. */
const BROCHURE_REVIEWS = [
  {
    name: 'Iftkhar Ahmed',
    quote:
      'The academy studies are going great, I\'m really happy that my child is studying well and their performance is improving!',
  },
  {
    name: 'Dr. Mulazim Hussain',
    quote:
      'Concept is very good academy for students. Its good teaching environment, hard working teachers and good results of students makes it a choice academy for students of Matric and intermediate levels. I\'ll highly recommend it for kids needing help for their preparations for exit exams.',
  },
  {
    name: 'Prof. Gaffar Shaheen',
    quote:
      'کانسیپٹ اکیڈمی ایک معیاری ادارہ ہے۔ یہاں تجربہ کار اساتذہ جدید طریقۂ تدریس کے ذریعے طلبا کی کامیابی کی جانب رہنمائی کرتے ہیں۔',
  },
];

const NEWEST_FIRST = { createdAt: -1, _id: -1 };
const sync = (action, id) => syncResource('review', 'websiteReviews', action, id);

const list = () => WebsiteReview.find().sort(NEWEST_FIRST).lean();
const listPublic = () => WebsiteReview.find({ visible: true }).sort(NEWEST_FIRST).select('name role quote photo rating').lean();

async function create(data) {
  const review = await WebsiteReview.create(data);
  sync('created', review._id);
  return review;
}

async function update(id, data) {
  const before = await WebsiteReview.findByIdAndUpdate(id, data, { runValidators: true });
  if (!before) throw new ApiError(404, 'This review no longer exists');
  if (data.photo !== undefined && data.photo !== before.photo) await removeUnusedPhoto(before.photo);
  sync('updated', id);
  return WebsiteReview.findById(id);
}

async function remove(id) {
  const review = await WebsiteReview.findByIdAndDelete(id);
  if (!review) throw new ApiError(404, 'This review no longer exists');
  await removeUnusedPhoto(review.photo);
  sync('deleted', id);
}

/** Adds the brochure reviews one time only, so deleted ones do not come back on restart. */
const seedBrochureReviewsOnce = () =>
  runOnce('website-reviews-from-brochure', async () => {
    if (await WebsiteReview.exists({})) return;
    const now = Date.now();
    await WebsiteReview.insertMany(BROCHURE_REVIEWS.map((r, i) => ({ ...r, createdAt: new Date(now - i * 1000) })));
  });

/** Adds the brochure photo and 5 stars to the brochure reviews that are still in the list. */
const seedBrochureReviewPhotosOnce = () =>
  runOnce('website-review-photos-from-brochure', async () => {
    for (const { name } of BROCHURE_REVIEWS) {
      const review = await WebsiteReview.findOne({ name, photo: { $in: ['', null] } });
      if (review) await review.set({ photo: await seedBrochurePhoto('review', name), rating: 5 }).save();
    }
  });

module.exports = { list, listPublic, create, update, remove, seedBrochureReviewsOnce, seedBrochureReviewPhotosOnce };
