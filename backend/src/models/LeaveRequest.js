const mongoose = require('mongoose');

const LEAVE_STATUSES = ['pending', 'approved', 'rejected', 'cancelled'];

/** Leave asked for by a staff member (for themselves) or by a parent (for their child). */
const leaveRequestSchema = new mongoose.Schema(
  {
    /** Who the leave is for: the applicant (staff) or `student`. */
    kind: { type: String, enum: ['staff', 'student'], required: true },
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademyStudent', default: null },
    /** First and last day, YYYY-MM-DD in the academy timezone (same day for one-day leave). */
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    endDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    /** School days in the range when it was sent (weekly off days and holidays left out). */
    schoolDays: { type: Number, default: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    /** File name inside uploads/leave (served only through the leave API). */
    attachment: { type: String, default: '' },
    status: { type: String, enum: LEAVE_STATUSES, default: 'pending' },
    adminNote: { type: String, trim: true, default: '', maxlength: 500 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    /** Days this approval marked as Leave in attendance. */
    markedDays: { type: [String], default: [] },
  },
  { timestamps: true, collection: 'leave_requests' }
);

leaveRequestSchema.index({ status: 1, createdAt: -1 });
leaveRequestSchema.index({ applicant: 1, startDate: -1 });
leaveRequestSchema.index({ student: 1, startDate: -1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
