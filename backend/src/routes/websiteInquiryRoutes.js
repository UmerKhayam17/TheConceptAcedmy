const { Router } = require('express');
const Joi = require('joi');
const ctrl = require('../controllers/websiteInquiryController');
const { protect } = require('../middleware/auth');
const { requireModulePermission } = require('../middleware/permissions');
const { validate } = require('../middleware/validate');

const router = Router();

const validId = validate(Joi.object({ id: Joi.string().hex().length(24).required() }), 'params');
const statusBody = validate(Joi.object({ status: Joi.string().valid('new', 'contacted', 'closed').required() }));

router.use(protect);
router.get('/', requireModulePermission('inquiry', 'view'), ctrl.list);
router.get('/new-count', requireModulePermission('inquiry', 'view'), ctrl.countNew);
router.patch('/:id', requireModulePermission('inquiry', 'edit'), validId, statusBody, ctrl.setStatus);
router.delete('/:id', requireModulePermission('inquiry', 'delete'), validId, ctrl.remove);

module.exports = router;
