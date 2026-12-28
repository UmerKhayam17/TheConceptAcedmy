const mongoose = require('mongoose');

/** Sections of the website Achievers page. */
const ACHIEVER_CATEGORIES = ['position', 'class12', 'class11', 'class10', 'class9', 'mdcat', 'ecat'];

/** Student shown on the website Achievers page. Only `visible` ones are shown to visitors. */
const websiteAchieverSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: ACHIEVER_CATEGORIES, required: true },
    /** As shown, e.g. "97%", "185/200" or "2nd Position". */
    result: { type: String, trim: true, default: '' },
    /** Small extra line, e.g. exam year or university. */
    note: { type: String, trim: true, default: '' },
    /** /uploads/website/... (login needed); visitors get it through /public/photos. */
    photo: { type: String, default: '' },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'website_achievers' }
);

module.exports = mongoose.model('WebsiteAchiever', websiteAchieverSchema);
module.exports.ACHIEVER_CATEGORIES = ACHIEVER_CATEGORIES;
