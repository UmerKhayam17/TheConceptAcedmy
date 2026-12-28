const { Router } = require('express');
const Joi = require('joi');
const ctrl = require('../controllers/websiteTeacherController');
const { protect } = require('../middleware/auth');
const { requireModulePermission } = require('../middleware/permissions');
const { uploadImage } = require('../middleware/uploadImage');
const { validate } = require('../middleware/validate');
const { TEACHER_GROUPS } = require('../models/WebsiteTeacher');
const { PHOTO_SRC } = require('../services/websitePhotoService');

const router = Router();

const fields = {
  name: Joi.string().trim().min(2).max(80),
  subjects: Joi.array()
    .items(Joi.string().trim().min(2).max(40))
    .max(6)
    .unique((a, b) => a.toLowerCase() === b.toLowerCase()),
  group: Joi.string().valid(...TEACHER_GROUPS),
  role: Joi.string().trim().allow('').max(60),
  note: Joi.string().trim().allow('').max(60),
  photo: Joi.string().pattern(PHOTO_SRC).allow(''),
  visible: Joi.boolean(),
};
const id = Joi.string().hex().length(24).required();
const createBody = Joi.object({ ...fields, name: fields.name.required() });
const updateBody = Joi.object(fields).min(1);
const swapBody = Joi.object({ first: id, second: id.invalid(Joi.ref('first')) });
const validId = validate(Joi.object({ id }), 'params');

router.use(protect);
router.get('/', requireModulePermission('faculty', 'view'), ctrl.list);
router.post('/', requireModulePermission('faculty', 'create'), validate(createBody), ctrl.create);
router.post('/photo', requireModulePermission('faculty', ['create', 'edit']), uploadImage.single('photo'), ctrl.uploadPhoto);
router.post('/swap', requireModulePermission('faculty', 'edit'), validate(swapBody), ctrl.swap);
router.patch('/:id', requireModulePermission('faculty', 'edit'), validId, validate(updateBody), ctrl.update);
router.delete('/:id', requireModulePermission('faculty', 'delete'), validId, ctrl.remove);

module.exports = router;
