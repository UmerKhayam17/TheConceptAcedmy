const mongoose = require('mongoose');

const academyAttendanceSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademyStudent',
      required: true,
      index: true,
    },
    date: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['present', 'absent', 'late', 'leave'],
      default: 'present',
    },
    /** manual | ai | auto (end-of-day absent job) — how this day was marked */
    source: {
      type: String,
      enum: ['manual', 'ai', 'auto'],
      default: 'manual',
    },
    checkIn: { type: Date },
    checkOut: { type: Date },
    confidence: { type: Number },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademySubject' },
    notes: { type: String, trim: true },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    /** Set when an approved leave request marked this day. */
    leaveRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'LeaveRequest' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    /** When absent parent alerts were confirmed/sent (null = pending admin confirm). */
    parentNotifiedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'attendances' }
);

// Day-level marks (no subject): one row per student per calendar day
academyAttendanceSchema.index(
  { studentId: 1, date: 1 },
  {
    unique: true,
    partialFilterExpression: {
      $or: [{ subjectId: { $exists: false } }, { subjectId: null }],
    },
  }
);
// Subject-period marks
academyAttendanceSchema.index(
  { studentId: 1, date: 1, subjectId: 1 },
  {
    unique: true,
    partialFilterExpression: { subjectId: { $type: 'objectId' } },
  }
);

module.exports = mongoose.model('AcademyAttendance', academyAttendanceSchema);
