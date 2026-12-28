const { Router } = require('express');
const Joi = require('joi');
const ctrl = require('../controllers/websiteAchieverController');
const { protect } = require('../middleware/auth');
const { requireModulePermission } = require('../middleware/permissions');
const { uploadImage } = require('../middleware/uploadImage');
const { validate } = require('../middleware/validate');
const { ACHIEVER_CATEGORIES } = require('../models/WebsiteAchiever');
const { PHOTO_SRC } = require('../services/websitePhotoService');

const router = Router();

const fields = {
  name: Joi.string().trim().min(2).max(80),
  category: Joi.string().valid(...ACHIEVER_CATEGORIES),
  result: Joi.string().trim().allow('').max(20),
  note: Joi.string().trim().allow('').max(60),
  photo: Joi.string().pattern(PHOTO_SRC).allow(''),
  visible: Joi.boolean(),
};
const createBody = Joi.object({ ...fields, name: fields.name.required(), category: fields.category.required() });
const updateBody = Joi.object(fields).min(1);
const validId = validate(Joi.object({ id: Joi.string().hex().length(24).required() }), 'params');

router.use(protect);
router.get('/', requireModulePermission('achiever', 'view'), ctrl.list);
router.post('/', requireModulePermission('achiever', 'create'), validate(createBody), ctrl.create);
router.post('/photo', requireModulePermission('achiever', ['create', 'edit']), uploadImage.single('photo'), ctrl.uploadPhoto);
router.patch('/:id', requireModulePermission('achiever', 'edit'), validId, validate(updateBody), ctrl.update);
router.delete('/:id', requireModulePermission('achiever', 'delete'), validId, ctrl.remove);

module.exports = router;
