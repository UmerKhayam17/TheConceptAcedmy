const mongoose = require('mongoose');

/**
 * A teacher's parent-meeting settings. One document per teacher (optional: no document
 * means defaults and bookings on). Meeting times are NOT stored here: they are the
 * teacher's free lecture periods in the published timetable (see appointmentService).
 */
const teacherAvailabilitySchema = new mongoose.Schema(
  {
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    slotMinutes: { type: Number, default: 15, min: 5, max: 120 },
    mode: { type: String, enum: ['in_person', 'online', 'both'], default: 'in_person' },
    location: { type: String, trim: true, default: '' },
    note: { type: String, trim: true, default: '' },
    /** Teacher can pause new bookings. */
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TeacherAvailability', teacherAvailabilitySchema);
