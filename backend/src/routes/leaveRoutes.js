const { Router } = require('express');
const Joi = require('joi');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { uploadLeaveFile } = require('../middleware/uploadImage');
const ctrl = require('../controllers/leaveController');

const ID = Joi.string().hex().length(24);

/** YYYY-MM-DD that exists in the calendar (31 Feb is refused). */
const DAY = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .custom((value, helpers) => {
    const d = new Date(`${value}T12:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value) ? value : helpers.error('any.invalid');
  })
  .messages({ 'string.pattern.base': 'Choose a valid date', 'any.invalid': 'Choose a valid date' });

const createBody = Joi.object({
  student: ID.allow(''),
  startDate: DAY.required(),
  endDate: DAY.required(),
  reason: Joi.string().trim().min(3).max(500).required(),
});
const noteBody = Joi.object({ note: Joi.string().trim().max(500).allow('') });
const bulkBody = noteBody.keys({
  ids: Joi.array().items(ID).unique().min(1).max(100).required(),
  action: Joi.string().valid('approve', 'reject').required(),
});
const validId = validate(Joi.object({ id: ID.required() }), 'params');

// Who may do what is decided in leaveService (own requests, own children, admins).
const router = Router();
router.use(protect);
router.get('/', ctrl.list);
router.post('/', uploadLeaveFile.single('attachment'), validate(createBody), ctrl.create);
router.patch('/bulk', validate(bulkBody), ctrl.answerMany);
router.get('/:id/attachment', validId, ctrl.attachment);
router.patch('/:id/approve', validId, validate(noteBody), ctrl.approve);
router.patch('/:id/reject', validId, validate(noteBody), ctrl.reject);
router.patch('/:id/cancel', validId, validate(noteBody), ctrl.cancel);

module.exports = router;
