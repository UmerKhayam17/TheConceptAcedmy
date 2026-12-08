const { Router } = require('express');
const Joi = require('joi');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const ctrl = require('../controllers/appointmentController');

const TIME = Joi.string()
  .trim()
  .pattern(/^\d{1,2}:\d{2}(\s*(AM|PM))?$/i)
  .messages({ 'string.pattern.base': 'Time must look like 13:30 or 1:30 PM' });
const ID = Joi.string().hex().length(24);

const availabilitySchema = Joi.object({
  teacher: ID,
  slotMinutes: Joi.number().integer().min(5).max(120).default(15),
  mode: Joi.string().valid('in_person', 'online', 'both').default('in_person'),
  location: Joi.string().trim().max(200).allow(''),
  note: Joi.string().trim().max(500).allow(''),
  active: Joi.boolean().default(true),
});

const createSchema = Joi.object({
  teacher: ID.required(),
  student: ID.required(),
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  startTime: TIME.required(),
  reason: Joi.string().trim().min(3).max(500).required(),
  mode: Joi.string().valid('in_person', 'online'),
});

const noteSchema = Joi.object({
  note: Joi.string().trim().max(500).allow(''),
  reason: Joi.string().trim().max(500).allow(''),
});

const rescheduleSchema = Joi.object({
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
  startTime: TIME.required(),
  endTime: TIME.allow(''),
  note: Joi.string().trim().max(500).allow(''),
});

const router = Router();
router.use(protect);

// Parent: pick a teacher and a free slot
router.get('/teachers', ctrl.teachers);
router.get('/slots', ctrl.slots);

// Teacher: meeting settings + weekly free periods from the timetable
router.get('/availability', ctrl.getAvailability);
router.put('/availability', validate(availabilitySchema), ctrl.saveAvailability);
router.get('/my-meeting-plan', ctrl.myMeetingPlan);

// Everyone: own appointments
router.get('/summary', ctrl.summary);
router.get('/', ctrl.list);
router.post('/', validate(createSchema), ctrl.create);
router.patch('/:id/approve', validate(noteSchema), ctrl.approve);
router.patch('/:id/reject', validate(noteSchema), ctrl.reject);
router.patch('/:id/reschedule', validate(rescheduleSchema), ctrl.reschedule);
router.patch('/:id/cancel', validate(noteSchema), ctrl.cancel);
router.patch('/:id/complete', validate(noteSchema), ctrl.complete);

module.exports = router;
