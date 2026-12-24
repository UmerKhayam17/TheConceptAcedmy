const { Router } = require('express');
const feeCtrl = require('../controllers/academy/academyFeeController');
const blogCtrl = require('../controllers/blogController');

/** No login: signed, expiring links (e.g. fee challan from a WhatsApp reminder) and published blog posts. */
const router = Router();
router.get('/challan/:token', feeCtrl.publicChallan);
router.get('/blogs', blogCtrl.publicList);
router.get('/blogs/:slug', blogCtrl.publicOne);
router.get('/blogs/:slug/images/:name', blogCtrl.publicImage);

module.exports = router;
