const mongoose = require('mongoose');

/** Sent by a visitor from the public website: an admission application or a contact message. */
const websiteInquirySchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ['admission', 'contact'], required: true },
    /** Student (admission) or sender (contact). */
    name: { type: String, required: true, trim: true },
    fatherName: { type: String, trim: true, default: '' },
    program: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, required: true, trim: true, lowercase: true },
    subject: { type: String, trim: true, default: '' },
    message: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['new', 'contacted', 'closed'], default: 'new' },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    handledAt: { type: Date },
  },
  { timestamps: true, collection: 'website_inquiries' }
);

websiteInquirySchema.index({ createdAt: -1 });

module.exports = mongoose.model('WebsiteInquiry', websiteInquirySchema);
