const catchAsync = require('../../utils/catchAsync');
const chargeService = require('../../services/academy/academyAdditionalChargeService');

/** Re-split unpaid vouchers after a charge changes (runs after the response). */
function resyncLater() {
  setImmediate(() => {
    require('../../services/academy/academyFeeService')
      .resyncUnpaidChallansForCharges()
      // eslint-disable-next-line no-console
      .catch((err) => console.error('[charges] resync unpaid vouchers failed:', err.message));
  });
}

const list = catchAsync(async (req, res) => {
  const data = await chargeService.listCharges({ status: req.query.status });
  res.json({ success: true, data });
});

const create = catchAsync(async (req, res) => {
  const data = await chargeService.createCharge(req.body, req.user._id);
  resyncLater();
  res.status(201).json({ success: true, data });
});

const update = catchAsync(async (req, res) => {
  const data = await chargeService.updateCharge(req.params.id, req.body);
  resyncLater();
  res.json({ success: true, data });
});

const remove = catchAsync(async (req, res) => {
  await chargeService.deleteCharge(req.params.id);
  resyncLater();
  res.json({ success: true, data: { deleted: true } });
});

module.exports = { list, create, update, remove };
