const { Router } = require('express');
const Joi = require('joi');
const rateLimit = require('express-rate-limit');
const feeCtrl = require('../controllers/academy/academyFeeController');
const blogCtrl = require('../controllers/blogController');
const inquiryCtrl = require('../controllers/websiteInquiryController');
const achieverCtrl = require('../controllers/websiteAchieverController');
const photoCtrl = require('../controllers/websitePhotoController');
const reviewCtrl = require('../controllers/websiteReviewController');
const teacherCtrl = require('../controllers/websiteTeacherController');
const { validate } = require('../middleware/validate');

/** No login: signed, expiring links (e.g. fee challan from a WhatsApp reminder), published blog posts, parent reviews, achievers, faculty and the website forms. */
const router = Router();
router.get('/challan/:token', feeCtrl.publicChallan);
router.get('/blogs', blogCtrl.publicList);
router.get('/blogs/:slug', blogCtrl.publicOne);
router.get('/blogs/:slug/images/:name', blogCtrl.publicImage);
router.get('/reviews', reviewCtrl.publicList);
router.get('/achievers', achieverCtrl.publicList);
router.get('/faculty', teacherCtrl.publicList);
router.get('/photos/:name', photoCtrl.publicPhoto);

const formLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many messages were sent from here. Please try again in 15 minutes or call us' },
});
const formFields = {
  email: Joi.string().trim().email({ tlds: false }).max(255).required(),
  website: Joi.string().allow('').max(200),
};
const admissionBody = Joi.object({
  ...formFields,
  name: Joi.string().trim().min(2).max(100).required(),
  fatherName: Joi.string().trim().min(2).max(100).required(),
  program: Joi.string().trim().min(2).max(100).required(),
  phone: Joi.string().trim().min(7).max(20).pattern(/^[0-9+\-\s()]+$/).required(),
  message: Joi.string().trim().allow('').max(1000),
});
const contactBody = Joi.object({
  ...formFields,
  name: Joi.string().trim().min(2).max(100).required(),
  subject: Joi.string().trim().min(2).max(150).required(),
  message: Joi.string().trim().min(5).max(1000).required(),
});
router.post('/admission', formLimiter, validate(admissionBody), inquiryCtrl.submit('admission'));
router.post('/contact', formLimiter, validate(contactBody), inquiryCtrl.submit('contact'));

module.exports = router;
