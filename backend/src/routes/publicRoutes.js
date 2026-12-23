const { Router } = require('express');
const feeCtrl = require('../controllers/academy/academyFeeController');

/** No login: signed, expiring links only (e.g. fee challan from a WhatsApp reminder). */
const router = Router();
router.get('/challan/:token', feeCtrl.publicChallan);

module.exports = router;
