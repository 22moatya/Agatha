const Booking = require('../models/booking.model');
const Room = require('../models/room.model');
const Payment = require('../models/payment.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { calcDeposit } = require('../utils/pricing');
const { holdMinutes } = require('../config/env');
const { parseStayDates, today } = require('../utils/dateHelpers');
const { notifyBookingCancelled } = require('../services/notification.service');

const { STATUSES } = Booking;

// الانتقالات المسموحة بين حالات الحجز
const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['checked_in', 'cancelled'],
  checked_in: ['checked_out'],
  checked_out: [],
  cancelled: [],
};

const isStaff = (user) => ['admin', 'staff'].includes(user.role);

// GET /api/v1/bookings/availability?checkIn=2026-12-01&checkOut=2026-12-05&guests=2&type=deluxe
const checkAvailability = catchAsync(async (req, res) => {
  const { checkIn, checkOut, nights } = parseStayDates(
    req.query.checkIn,
    req.query.checkOut
  );

  const filter = { status: 'available' };

  if (req.query.guests) {
    const guests = Number(req.query.guests);
    if (!Number.isInteger(guests) || guests < 1) {
      throw new ApiError(400, 'guests must be a positive integer');
    }
    filter.capacity = { $gte: guests };
  }

  if (req.query.type) filter.type = String(req.query.type);

  // الغرف المحجوزة في الفترة دي
  const bookedRoomIds = await Booking.distinct(
    'room',
    Booking.overlapFilter(checkIn, checkOut)
  );
  filter._id = { $nin: bookedRoomIds };

  const rooms = await Room.find(filter)
    .populate('amenities', 'name icon')
    .sort('pricePerNight');

  const data = rooms.map((room) => ({
    ...room.toObject(),
    nights,
    totalPrice: room.pricePerNight * nights,
  }));

  res.status(200).json({
    status: 'success',
    results: data.length,
    data: { rooms: data },
  });
});

// POST /api/v1/bookings
const createBooking = catchAsync(async (req, res) => {
  const { roomId, specialRequests } = req.body;

  if (!roomId) throw new ApiError(400, 'roomId is required');

  const { checkIn, checkOut, nights } = parseStayDates(
    req.body.checkIn,
    req.body.checkOut
  );

  const guests = Number(req.body.guests ?? 1);
  if (!Number.isInteger(guests) || guests < 1) {
    throw new ApiError(400, 'guests must be a positive integer');
  }

  const room = await Room.findById(roomId);
  if (!room || room.status !== 'available') {
    throw new ApiError(404, 'Room not found or not available');
  }

  if (guests > room.capacity) {
    throw new ApiError(400, `This room allows a maximum of ${room.capacity} guests`);
  }

  const conflict = await Booking.exists({
    room: room._id,
    ...Booking.overlapFilter(checkIn, checkOut),
  });
  if (conflict) {
    throw new ApiError(409, 'This room is already booked for the selected dates');
  }

    const totalPrice = room.pricePerNight * nights;

  const booking = await Booking.create({
    user: req.user._id,
    room: room._id,
    checkIn,
    checkOut,
    guests,
    nights,
    pricePerNight: room.pricePerNight,
    totalPrice,
    ...calcDeposit(totalPrice),
    holdExpiresAt: new Date(Date.now() + holdMinutes * 60 * 1000),
    specialRequests,
  });

  await booking.populate('room', 'name roomNumber type images');

  res.status(201).json({ status: 'success', data: { booking } });
});

// GET /api/v1/bookings/my
const getMyBookings = catchAsync(async (req, res) => {
  const bookings = await Booking.find({ user: req.user._id })
    .populate('room', 'name roomNumber type images')
    .sort('-createdAt');

  res.status(200).json({
    status: 'success',
    results: bookings.length,
    data: { bookings },
  });
});

// GET /api/v1/bookings   (admin / staff)
const getAllBookings = catchAsync(async (req, res) => {
  const { status, room, user, paymentStatus } = req.query;
  const filter = {};

  if (status) {
    if (!STATUSES.includes(String(status))) {
      throw new ApiError(400, `status must be one of: ${STATUSES.join(', ')}`);
    }
    filter.status = String(status);
  }
  if (room) filter.room = String(room);
  if (user) filter.user = String(user);
  if (paymentStatus) filter.paymentStatus = String(paymentStatus);

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('room', 'name roomNumber type')
      .populate('user', 'name email phone')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);

  res.status(200).json({
    status: 'success',
    results: bookings.length,
    total,
    page,
    pages: Math.ceil(total / limit),
    data: { bookings },
  });
});

// GET /api/v1/bookings/:id
const getBooking = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('room', 'name roomNumber type images')
    .populate('user', 'name email phone');

  // النزيل مايشوفش غير حجوزاته. ونرجع 404 مش 403 عشان مانكشفش وجود حجوزات الغير
  if (!booking || (!isStaff(req.user) && !booking.user._id.equals(req.user._id))) {
    throw new ApiError(404, 'Booking not found');
  }

  res.status(200).json({ status: 'success', data: { booking } });
});

// PATCH /api/v1/bookings/:id/cancel
// body (النزيل):  { "confirmForfeit": true }   لو العربون اتدفع
// body (الموظف):  { "refundDeposit": true }    لو الفندق هو اللي لغى
const cancelBooking = catchAsync(async (req, res) => {
  const booking = await Booking.findById(req.params.id);

  if (!booking || (!isStaff(req.user) && !booking.user.equals(req.user._id))) {
    throw new ApiError(404, 'Booking not found');
  }

  if (!['pending', 'confirmed'].includes(booking.status)) {
    throw new ApiError(400, `Cannot cancel a booking with status "${booking.status}"`);
  }

  if (!isStaff(req.user) && booking.checkIn <= today()) {
    throw new ApiError(400, 'Cannot cancel on or after the check-in date. Please contact the hotel');
  }

  const depositPaid = ['deposit_paid', 'paid'].includes(booking.paymentStatus);
  const refundDeposit = isStaff(req.user) && req.body?.refundDeposit === true;

  // النزيل لازم يوافق صراحة إنه هيخسر العربون
  if (depositPaid && !isStaff(req.user) && req.body?.confirmForfeit !== true) {
    throw new ApiError(
      400,
      `Cancelling will forfeit your deposit of ${booking.depositAmount} EGP. The deposit is non-refundable. Send confirmForfeit: true to proceed`
    );
  }

  booking.status = 'cancelled';
  booking.cancelledAt = new Date();
  await booking.save();

  // لو الفندق هو اللي لغى: نعلّم الدفع عشان يترجّع يدوي
  if (depositPaid && refundDeposit) {
    await Payment.updateMany(
      { booking: booking._id, status: 'paid' },
      { needsRefund: true }
    );
  }
    notifyBookingCancelled(booking._id, {
    depositPaid,
    refundPending: depositPaid && refundDeposit,
  });

  res.status(200).json({
    status: 'success',
    data: {
      booking,
      depositForfeited: depositPaid && !refundDeposit,
      refundPending: depositPaid && refundDeposit,
    },
  });
});

// PATCH /api/v1/bookings/:id/status   (admin / staff)
const updateBookingStatus = catchAsync(async (req, res) => {
  const { status } = req.body;

  if (!STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${STATUSES.join(', ')}`);
  }

  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found');
  if (status === 'cancelled') {
    throw new ApiError(400, 'Use the cancel endpoint to cancel a booking');
  }
  if (!TRANSITIONS[booking.status].includes(status)) {
    throw new ApiError(
      400,
      `Cannot change status from "${booking.status}" to "${status}"`
    );
  }
      // مينفعش يتأكد حجز من غير عربون (الأدمن بس يقدر، مثلاً لحجز تليفوني اتدفع كاش)
  if (
    status === 'confirmed' &&
    booking.paymentStatus === 'unpaid' &&
    req.user.role !== 'admin'
  ) {
    throw new ApiError(400, 'The booking deposit has not been paid yet');
  }
  booking.status = status;
  if (status === 'cancelled') booking.cancelledAt = new Date();
  await booking.save();

  res.status(200).json({ status: 'success', data: { booking } });
});

module.exports = {
  checkAvailability,
  createBooking,
  getMyBookings,
  getAllBookings,
  getBooking,
  cancelBooking,
  updateBookingStatus,
};