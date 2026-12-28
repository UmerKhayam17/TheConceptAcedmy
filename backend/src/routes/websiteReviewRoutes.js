const { Router } = require('express');
const Joi = require('joi');
const ctrl = require('../controllers/websiteReviewController');
const { protect } = require('../middleware/auth');
const { requireModulePermission } = require('../middleware/permissions');
const { uploadImage } = require('../middleware/uploadImage');
const { validate } = require('../middleware/validate');
const { PHOTO_SRC } = require('../services/websitePhotoService');

const router = Router();

const fields = {
  name: Joi.string().trim().min(2).max(80),
  role: Joi.string().trim().max(60).empty(''),
  quote: Joi.string().trim().min(5).max(600),
  photo: Joi.string().pattern(PHOTO_SRC).allow(''),
  rating: Joi.number().integer().min(0).max(5),
  visible: Joi.boolean(),
};
const createBody = Joi.object({ ...fields, name: fields.name.required(), quote: fields.quote.required(), role: fields.role.default('Parent') });
const updateBody = Joi.object(fields).min(1);
const validId = validate(Joi.object({ id: Joi.string().hex().length(24).required() }), 'params');

router.use(protect);
router.get('/', requireModulePermission('review', 'view'), ctrl.list);
router.post('/', requireModulePermission('review', 'create'), validate(createBody), ctrl.create);
router.post('/photo', requireModulePermission('review', ['create', 'edit']), uploadImage.single('photo'), ctrl.uploadPhoto);
router.patch('/:id', requireModulePermission('review', 'edit'), validId, validate(updateBody), ctrl.update);
router.delete('/:id', requireModulePermission('review', 'delete'), validId, ctrl.remove);

module.exports = router;
