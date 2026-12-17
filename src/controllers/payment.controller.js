const mongoose = require('mongoose');
const Payment = require('../models/payment.model');
const Booking = require('../models/booking.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { calcDeposit } = require('../utils/pricing');
const { holdMinutes, frontendUrl } = require('../config/env');
const {
  createSession,
  verifyRedirectSignature,
  verifyWebhookSignature,
} = require('../services/kashier.service');
const { markPaid, markFailed } = require('../services/payment.service');

const CURRENCY = 'EGP';
const isStaff = (user) => ['admin', 'staff'].includes(user.role);

// POST /api/v1/payments/checkout   { "bookingId": "..." }
const createCheckout = catchAsync(async (req, res) => {
  const { bookingId } = req.body;
  if (!bookingId) throw new ApiError(400, 'bookingId is required');

  const booking = await Booking.findById(bookingId);
  if (!booking || !booking.user.equals(req.user._id)) {
    throw new ApiError(404, 'Booking not found');
  }

  if (booking.status !== 'pending' || booking.paymentStatus !== 'unpaid') {
    throw new ApiError(400, 'This booking is not awaiting a deposit');
  }

  const now = new Date();

  // لو المهلة خلصت: نتأكد إن الغرفة لسه فاضية ونمدّد المهلة، وإلا نلغي الحجز
  if (!booking.holdExpiresAt || booking.holdExpiresAt < now) {
    const conflict = await Booking.exists({
      _id: { $ne: booking._id },
      room: booking.room,
      ...Booking.overlapFilter(booking.checkIn, booking.checkOut),
    });

    if (conflict) {
      booking.status = 'cancelled';
      booking.cancelledAt = now;
      await booking.save();
      throw new ApiError(409, 'The booking hold expired and the room is no longer available');
    }

    booking.holdExpiresAt = new Date(now.getTime() + holdMinutes * 60 * 1000);
  }

  // حجوزات قديمة اتعملت قبل نظام العربون
  if (!booking.depositAmount) {
    Object.assign(booking, calcDeposit(booking.totalPrice));
  }
  await booking.save();

  // لو فيه محاولة دفع سارية، نرجّع نفس الرابط
  const existing = await Payment.findOne({
    booking: booking._id,
    status: 'pending',
    expiresAt: { $gt: now },
    sessionUrl: { $exists: true },
  });

  let payment = existing;

  if (!payment) {
    payment = new Payment({
      booking: booking._id,
      user: req.user._id,
      amount: booking.depositAmount,
      currency: CURRENCY,
      expiresAt: booking.holdExpiresAt,
    });

      const session = await createSession({
      orderId: payment._id.toString(),
      amount: payment.amount,
      currency: payment.currency,
      email: req.user.email,
      customerReference: req.user._id.toString(),
      description: 'Hotel booking deposit',
      expireAt: booking.holdExpiresAt,
    });

    payment.sessionId = session.sessionId;
    payment.sessionUrl = session.sessionUrl;
    await payment.save();
  }

   res.status(200).json({
    status: 'success',
    data: {
      sessionUrl: payment.sessionUrl,
      depositAmount: booking.depositAmount,
      remainingAmount: booking.remainingAmount,
      currency: payment.currency,
      expiresAt: payment.expiresAt,
      refundPolicy: 'The deposit is non-refundable if the booking is cancelled',
    },
  });
});

// GET /api/v1/payments/kashier/return   (النزيل بيرجع من صفحة Kashier)
const kashierReturn = async (req, res) => {
  const back = (status, bookingId) =>
    res.redirect(
      `${frontendUrl}/payment-result?status=${status}${bookingId ? `&bookingId=${bookingId}` : ''}`
    );

  try {
    const q = req.query;

    if (!verifyRedirectSignature(q) || !mongoose.isValidObjectId(q.merchantOrderId)) {
      return back('invalid');
    }

    const payment = await Payment.findById(q.merchantOrderId);
    if (!payment) return back('invalid');

    if (q.paymentStatus === 'SUCCESS') {
      const result = await markPaid(payment, {
        transactionId: q.transactionId,
        amount: q.amount,
        currency: q.currency,
        maskedCard: q.maskedCard,
      });
      return back(result.needsRefund ? 'problem' : 'success', payment.booking);
    }

    await markFailed(payment);
    return back('failed', payment.booking);
  } catch (err) {
    console.error('Kashier return error:', err.message);
    return back('error');
  }
};

// POST /api/v1/payments/kashier/webhook   (Kashier بيكلم السيرفر مباشرة)
const kashierWebhook = catchAsync(async (req, res) => {
  const { data, event } = req.body || {};

  if (!verifyWebhookSignature(data, req.get('x-kashier-signature'))) {
    return res.status(401).end();
  }

  // مانتصرفش إلا في الحقول اللي عليها التوقيع
  const signed = new Set(data.signatureKeys);
  const needed = ['status', 'amount', 'currency', 'merchantOrderId', 'transactionId'];
  if (!needed.every((key) => signed.has(key))) return res.status(400).end();

  if (event !== 'pay' || !mongoose.isValidObjectId(data.merchantOrderId)) {
    return res.status(200).end();
  }

  const payment = await Payment.findById(data.merchantOrderId);
  if (!payment) return res.status(200).end();

  // اتعالج قبل كده (409 معناها "وصلني خلاص" عند Kashier)
  if (payment.status === 'paid') return res.status(409).end();

  if (data.status === 'SUCCESS') {
    await markPaid(payment, {
      transactionId: data.transactionId,
      amount: data.amount,
      currency: data.currency,
    });
  } else if (data.status === 'FAILURE') {
    await markFailed(payment);
  }

  res.status(200).end();
});

// GET /api/v1/payments/booking/:bookingId
const getBookingPayments = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);

  if (!booking || (!isStaff(req.user) && !booking.user.equals(req.user._id))) {
    throw new ApiError(404, 'Booking not found');
  }

  const payments = await Payment.find({ booking: booking._id })
    .select('-sessionUrl -sessionId')
    .sort('-createdAt');

  res.status(200).json({
    status: 'success',
    data: {
      summary: {
        totalPrice: booking.totalPrice,
        depositAmount: booking.depositAmount,
        remainingAmount: booking.remainingAmount,
        paymentStatus: booking.paymentStatus,
      },
      payments,
    },
  });
});

// PATCH /api/v1/payments/booking/:bookingId/collect-balance   (admin / staff)
const collectBalance = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking) throw new ApiError(404, 'Booking not found');

  if (booking.paymentStatus !== 'deposit_paid') {
    throw new ApiError(400, 'The deposit has not been paid, or the balance was already collected');
  }

  if (!['confirmed', 'checked_in'].includes(booking.status)) {
    throw new ApiError(400, `Cannot collect payment for a booking with status "${booking.status}"`);
  }

  booking.paymentStatus = 'paid';
  booking.balancePaidAt = new Date();
  booking.balanceCollectedBy = req.user._id;
  await booking.save();

  res.status(200).json({ status: 'success', data: { booking } });
});

// GET /api/v1/payments?status=paid&needsRefund=true   (admin / staff)
const listPayments = catchAsync(async (req, res) => {
  const filter = {};

  if (req.query.status) filter.status = String(req.query.status);
  if (req.query.booking) filter.booking = String(req.query.booking);
  if (req.query.needsRefund === 'true') filter.needsRefund = true;

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .select('-sessionUrl')
      .populate('user', 'name email phone')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
    Payment.countDocuments(filter),
  ]);

  res.status(200).json({
    status: 'success',
    results: payments.length,
    total,
    page,
    pages: Math.ceil(total / limit),
    data: { payments },
  });
});

// PATCH /api/v1/payments/:id/mark-refunded   (admin)
// بعد ما ترجّع الفلوس يدوي من لوحة Kashier
const markRefunded = catchAsync(async (req, res) => {
  const payment = await Payment.findById(req.params.id);
  if (!payment) throw new ApiError(404, 'Payment not found');

  if (payment.status !== 'paid' || !payment.needsRefund) {
    throw new ApiError(400, 'This payment is not marked for refund');
  }

  payment.status = 'refunded';
  payment.needsRefund = false;
  payment.refundedAt = new Date();
  await payment.save();

  await Booking.updateOne({ _id: payment.booking }, { paymentStatus: 'refunded' });

  res.status(200).json({ status: 'success', data: { payment } });
});


module.exports = {
  createCheckout,
  kashierReturn,
  kashierWebhook,
  getBookingPayments,
  collectBalance,
  listPayments,
  markRefunded,
};