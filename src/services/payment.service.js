const Payment = require('../models/payment.model');
const Booking = require('../models/booking.model');
const ApiError = require('../utils/ApiError');
const { notifyBookingConfirmed } = require('./notification.service');


// بيأكد الدفع والحجز. آمن لو اتنادى أكتر من مرة (الـ Redirect والـ Webhook الاتنين بيوصلوا هنا)
const markPaid = async (payment, { transactionId, amount, currency, maskedCard }) => {
  if (payment.status === 'paid') return payment;

  if (Math.abs(Number(amount) - payment.amount) > 0.005 || currency !== payment.currency) {
    console.error(`Payment ${payment._id}: amount mismatch`, { amount, currency });
    throw new ApiError(400, 'Paid amount does not match the order');
  }

  // "نحجز" الدفع ذرياً عشان لو طلبين وصلوا مع بعض، واحد بس يكمل
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $ne: 'paid' } },
    { status: 'paid', transactionId, maskedCard, paidAt: new Date() },
    { new: true }
  );
  if (!claimed) return Payment.findById(payment._id);

  const booking = await Booking.findOneAndUpdate(
    { _id: claimed.booking, status: 'pending', paymentStatus: 'unpaid' },
    {
      status: 'confirmed',
      paymentStatus: 'deposit_paid',
      $unset: { holdExpiresAt: 1 },
    },
    { new: true }
  );

    if (!booking) {
    claimed.needsRefund = true;
    await claimed.save();
    console.error(`Payment ${claimed._id} paid but booking ${claimed.booking} could not be confirmed`);
  } else {
    // بنبعت التأكيد مرة واحدة بس: اللي كسب تحديث الحجز هو بس اللي بيوصل هنا
    notifyBookingConfirmed(booking._id);
  }

  return claimed;
};

const markFailed = (payment) =>
  Payment.updateOne({ _id: payment._id, status: 'pending' }, { status: 'failed' });

module.exports = { markPaid, markFailed };