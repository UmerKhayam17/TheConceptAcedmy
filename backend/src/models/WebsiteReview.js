const mongoose = require('mongoose');

/** Parent review for the public website. Only `visible` reviews are shown to visitors. */
const websiteReviewSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    /** Small line under the name, e.g. "Parent" or "Parent, Class 10". */
    role: { type: String, trim: true, default: 'Parent' },
    quote: { type: String, required: true, trim: true },
    /** /uploads/website/... (login needed); visitors get it through /public/photos. */
    photo: { type: String, default: '' },
    /** Stars given by the parent, 1-5. 0: no stars shown. */
    rating: { type: Number, min: 0, max: 5, default: 0 },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'website_reviews' }
);

websiteReviewSchema.index({ visible: 1, createdAt: -1 });

module.exports = mongoose.model('WebsiteReview', websiteReviewSchema);
