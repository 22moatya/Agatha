const Booking = require('../models/booking.model');
const Payment = require('../models/payment.model');
const { notifyBookingExpired } = require('../services/notification.service');

// بيلغي الحجوزات اللي مهلة دفعها خلصت من غير عربون وبيبلّغ أصحابها
const expireUnpaidBookings = async () => {
  const now = new Date();

  const expired = await Booking.find({
    status: 'pending',
    paymentStatus: 'unpaid',
    holdExpiresAt: { $lt: now },
  }).select('_id');

  let count = 0;

  for (const { _id } of expired) {
    // ذرّي: لو العربون اتدفع في نفس اللحظة مش هيتلغي
    const cancelled = await Booking.findOneAndUpdate(
      { _id, status: 'pending', paymentStatus: 'unpaid' },
      { status: 'cancelled', cancelledAt: now },
      { new: true }
    );
    if (!cancelled) continue;

    await Payment.updateMany({ booking: _id, status: 'pending' }, { status: 'expired' });
    notifyBookingExpired(_id);
    count += 1;
  }

  if (count > 0) console.log(`Expired ${count} unpaid booking(s)`);
};

module.exports = { expireUnpaidBookings };