const mongoose = require('mongoose');

const APPOINTMENT_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'];
/** Statuses that hold the teacher's slot (nobody else can book it). */
const HOLDING_STATUSES = ['pending', 'approved', 'completed'];

const appointmentSchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'AcademyStudent', required: true },
    session: { type: mongoose.Schema.Types.ObjectId, ref: 'Session' },
    /** School day YYYY-MM-DD and 24h "HH:mm" times, in the academy timezone. */
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    reason: { type: String, trim: true, required: true, maxlength: 500 },
    mode: { type: String, enum: ['in_person', 'online'], default: 'in_person' },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: 'pending', index: true },
    /** True while the slot is held; drives the double-booking unique index. */
    holdsSlot: { type: Boolean, default: true },
    teacherNote: { type: String, trim: true, default: '', maxlength: 500 },
    cancelReason: { type: String, trim: true, default: '', maxlength: 500 },
    cancelledBy: { type: String, enum: ['parent', 'teacher', 'admin', null], default: null },
    respondedAt: { type: Date },
    reminderSentAt: { type: Date },
    /** Set when the teacher moved the meeting to another time: the time the parent asked for. */
    rescheduledFrom: {
      date: { type: String },
      startTime: { type: String },
      endTime: { type: String },
    },
    rescheduledAt: { type: Date },
  },
  { timestamps: true }
);

/** One live booking per teacher slot — blocks two parents booking the same time. */
appointmentSchema.index(
  { teacher: 1, date: 1, startTime: 1 },
  { unique: true, partialFilterExpression: { holdsSlot: true } }
);
appointmentSchema.index({ parent: 1, date: -1 });
appointmentSchema.index({ teacher: 1, date: -1 });

appointmentSchema.pre('save', function syncHold(next) {
  this.holdsSlot = HOLDING_STATUSES.includes(this.status);
  next();
});

module.exports = mongoose.model('Appointment', appointmentSchema);
module.exports.APPOINTMENT_STATUSES = APPOINTMENT_STATUSES;
module.exports.HOLDING_STATUSES = HOLDING_STATUSES;
