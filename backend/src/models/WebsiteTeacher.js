const mongoose = require('mongoose');

/** Extra sections of the website Faculty page; empty for people who are only teachers. */
const TEACHER_GROUPS = ['', 'leadership', 'council'];

/** Person shown on the website Faculty page. Only `visible` ones are shown to visitors. */
const websiteTeacherSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    /** Each subject lists the person in its "Faculty of ..." section. */
    subjects: { type: [String], default: [] },
    group: { type: String, enum: TEACHER_GROUPS, default: '' },
    /** Title shown in the leadership or council section, e.g. "Vice Principal". */
    role: { type: String, trim: true, default: '' },
    /** Small extra line, e.g. "Gold Medalist". */
    note: { type: String, trim: true, default: '' },
    /** /uploads/website/... (login needed); visitors get it through /public/photos. */
    photo: { type: String, default: '' },
    visible: { type: Boolean, default: true },
    /** Smaller numbers are shown first in every section. */
    position: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'website_teachers' }
);

module.exports = mongoose.model('WebsiteTeacher', websiteTeacherSchema);
module.exports.TEACHER_GROUPS = TEACHER_GROUPS;
