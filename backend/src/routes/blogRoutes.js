const { Router } = require('express');
const Joi = require('joi');
const ctrl = require('../controllers/blogController');
const { protect } = require('../middleware/auth');
const { requireModulePermission } = require('../middleware/permissions');
const { uploadImage } = require('../middleware/uploadImage');
const { validate } = require('../middleware/validate');
const { IMAGE_SRC } = require('../utils/blogContent');

const router = Router();

const fields = {
  title: Joi.string().trim().max(150),
  category: Joi.string().trim().allow('').max(40),
  excerpt: Joi.string().trim().allow('').max(300),
  // Checked and cleaned node by node in utils/blogContent.
  content: Joi.object({ type: Joi.string().valid('doc').required(), content: Joi.array() }).unknown(),
  author: Joi.string().trim().allow('').max(80),
  coverImage: Joi.string().pattern(IMAGE_SRC).allow(''),
  // Empty: made from the title.
  slug: Joi.string().trim().allow('').max(80),
  focusKeyword: Joi.string().trim().allow('').max(80),
  seoTitle: Joi.string().trim().allow('').max(70),
  metaDescription: Joi.string().trim().allow('').max(200),
  seoScore: Joi.number().integer().min(0).max(100),
  status: Joi.string().valid('draft', 'published'),
};
const createBody = Joi.object({
  ...fields,
  title: fields.title.required(),
  content: fields.content.required(),
  category: fields.category.empty('').default('General'),
});
const updateBody = Joi.object(fields).min(1);

const validId = validate(Joi.object({ id: Joi.string().hex().length(24).required() }), 'params');

router.use(protect);
router.get('/', requireModulePermission('blog', 'view'), ctrl.list);
router.post('/', requireModulePermission('blog', 'create'), validate(createBody), ctrl.create);
router.post('/images', requireModulePermission('blog', ['create', 'edit']), uploadImage.single('image'), ctrl.uploadImage);
router.get('/:id', requireModulePermission('blog', 'view'), validId, ctrl.getOne);
router.patch('/:id', requireModulePermission('blog', 'edit'), validId, validate(updateBody), ctrl.update);
router.delete('/:id', requireModulePermission('blog', 'delete'), validId, ctrl.remove);

module.exports = router;
