const Room = require('../models/room.model');
const Booking = require('../models/booking.model');
const Payment = require('../models/payment.model');
const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { DAY_MS, today, nightsBetween, parseRange } = require('../utils/dateHelpers');

const ROLES = ['guest', 'staff', 'admin'];

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;
const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
const dayString = (date) => date.toISOString().slice(0, 10);

// مجموع حقل معين وعدد السجلات المطابقة
const sumOf = async (Model, match, field) => {
  const [row] = await Model.aggregate([
    { $match: match },
    { $group: { _id: null, total: { $sum: field }, count: { $sum: 1 } } },
  ]);
  return { total: round2(row?.total || 0), count: row?.count || 0 };
};

// GET /api/v1/admin/overview   (admin / staff)
const getOverview = catchAsync(async (req, res) => {
  const start = today();
  const end = new Date(start.getTime() + DAY_MS);

  const [
    roomsByStatus,
    bookingsByStatus,
    guests,
    arrivalsToday,
    departuresToday,
    inHouse,
    awaitingDeposit,
    refundsPending,
  ] = await Promise.all([
    Room.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    User.countDocuments({ role: 'guest' }),
    Booking.countDocuments({ status: 'confirmed', checkIn: { $gte: start, $lt: end } }),
    Booking.countDocuments({ status: 'checked_in', checkOut: { $gte: start, $lt: end } }),
    Booking.countDocuments({ status: 'checked_in' }),
    Booking.countDocuments({ status: 'pending', holdExpiresAt: { $gt: new Date() } }),
    Payment.countDocuments({ needsRefund: true }),
  ]);

  const rooms = toMap(roomsByStatus);
  const totalRooms = Object.values(rooms).reduce((a, b) => a + b, 0);

  res.status(200).json({
    status: 'success',
    data: {
      rooms: { total: totalRooms, ...rooms },
      bookings: toMap(bookingsByStatus),
      guests,
      today: {
        arrivals: arrivalsToday,
        departures: departuresToday,
        inHouse,
        occupancyRate: totalRooms ? round1((inHouse / totalRooms) * 100) : 0,
      },
      attention: { awaitingDeposit, refundsPending },
    },
  });
});

// GET /api/v1/admin/today   (admin / staff)
const getToday = catchAsync(async (req, res) => {
  const start = today();
  const end = new Date(start.getTime() + DAY_MS);

  const fields =
    'checkIn checkOut guests status paymentStatus remainingAmount specialRequests';
  const populate = [
    { path: 'user', select: 'name phone' },
    { path: 'room', select: 'name roomNumber' },
  ];

  const [arrivals, departures, inHouse] = await Promise.all([
    Booking.find({ status: 'confirmed', checkIn: { $gte: start, $lt: end } })
      .select(fields)
      .populate(populate)
      .sort('createdAt'),
    Booking.find({ status: 'checked_in', checkOut: { $gte: start, $lt: end } })
      .select(fields)
      .populate(populate)
      .sort('createdAt'),
    Booking.find({ status: 'checked_in' })
      .select(fields)
      .populate(populate)
      .sort('checkOut'),
  ]);

  res.status(200).json({
    status: 'success',
    data: { date: dayString(start), arrivals, departures, inHouse },
  });
});

// GET /api/v1/admin/revenue?from=2026-11-01&to=2026-11-30   (admin)
const getRevenue = catchAsync(async (req, res) => {
  const { from, end } = parseRange(req.query.from, req.query.to);
  const range = { $gte: from, $lt: end };

  const [deposits, refunds, balances, forfeited, outstanding, daily] = await Promise.all([
    sumOf(Payment, { status: { $in: ['paid', 'refunded'] }, paidAt: range }, '$amount'),
    sumOf(Payment, { status: 'refunded', refundedAt: range }, '$amount'),
    sumOf(Booking, { balancePaidAt: range }, '$remainingAmount'),
    sumOf(
      Booking,
      { status: 'cancelled', paymentStatus: { $in: ['deposit_paid', 'paid'] }, cancelledAt: range },
      '$depositAmount'
    ),
    sumOf(
      Booking,
      { status: { $in: ['confirmed', 'checked_in'] }, paymentStatus: 'deposit_paid', checkIn: range },
      '$remainingAmount'
    ),
    Payment.aggregate([
      { $match: { status: { $in: ['paid', 'refunded'] }, paidAt: range } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  res.status(200).json({
    status: 'success',
    data: {
      currency: 'EGP',
      range: { from: dayString(from), to: dayString(new Date(end.getTime() - DAY_MS)) },
      depositsCollected: deposits,
      balancesCollected: balances,
      refunded: refunds,
      // إجمالي الفلوس اللي دخلت فعلاً (العربون + الباقي - المسترد)
      totalCollected: round2(deposits.total + balances.total - refunds.total),
      // جزء من العربون المحصّل: عرابين حجوزات اتلغت ومش مستردة
      forfeitedDeposits: forfeited,
      // باقي لسه هيتحصّل في الفندق لحجوزات مؤكدة بتبدأ في المدى ده
      outstandingBalances: outstanding,
      dailyDeposits: daily.map((d) => ({ date: d._id, total: round2(d.total), count: d.count })),
    },
  });
});

// GET /api/v1/admin/occupancy?from=2026-11-01&to=2026-11-30   (admin)
const getOccupancy = catchAsync(async (req, res) => {
  const { from, end, days } = parseRange(req.query.from, req.query.to);

  const [totalRooms, bookings] = await Promise.all([
    Room.countDocuments(),
    Booking.find({
      status: { $in: ['confirmed', 'checked_in', 'checked_out'] },
      checkIn: { $lt: end },
      checkOut: { $gt: from },
    })
      .select('checkIn checkOut pricePerNight')
      .lean(),
  ]);

  let occupiedNights = 0;
  let roomRevenue = 0;

  for (const b of bookings) {
    // بنحسب الليالي اللي بتقع جوه المدى بس
    const s = b.checkIn > from ? b.checkIn : from;
    const e = b.checkOut < end ? b.checkOut : end;
    const nights = nightsBetween(s, e);
    occupiedNights += nights;
    roomRevenue += nights * b.pricePerNight;
  }

  const availableNights = totalRooms * days;

  res.status(200).json({
    status: 'success',
    data: {
      range: { from: dayString(from), to: dayString(new Date(end.getTime() - DAY_MS)) },
      totalRooms,
      availableNights,
      occupiedNights,
      occupancyRate: availableNights ? round1((occupiedNights / availableNights) * 100) : 0,
      // متوسط سعر الليلة المحجوزة
      averageNightlyRate: occupiedNights ? round2(roomRevenue / occupiedNights) : 0,
      // إيراد الغرف لكل غرفة متاحة (RevPAR)
      revenuePerAvailableRoom: availableNights ? round2(roomRevenue / availableNights) : 0,
      roomRevenue: round2(roomRevenue),
    },
  });
});

// GET /api/v1/admin/users?role=guest&search=mostafa&page=1&limit=10   (admin)
const getUsers = catchAsync(async (req, res) => {
  const filter = {};

  if (req.query.role) {
    if (!ROLES.includes(String(req.query.role))) {
      throw new ApiError(400, `role must be one of: ${ROLES.join(', ')}`);
    }
    filter.role = String(req.query.role);
  }

  if (req.query.search) {
    // نهرّب الرموز الخاصة عشان البحث يبقى نص عادي مش regex من العميل
    const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  res.status(200).json({
    status: 'success',
    results: users.length,
    total,
    page,
    pages: Math.ceil(total / limit),
    data: { users },
  });
});

// PATCH /api/v1/admin/users/:id   { "role": "staff" }  أو  { "isActive": false }   (admin)
const updateUser = catchAsync(async (req, res) => {
  const { role, isActive } = req.body;

  if (req.params.id === req.user._id.toString()) {
    throw new ApiError(400, 'You cannot change your own role or status');
  }

  const update = {};

  if (role !== undefined) {
    if (!ROLES.includes(role)) {
      throw new ApiError(400, `role must be one of: ${ROLES.join(', ')}`);
    }
    update.role = role;
  }

  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') {
      throw new ApiError(400, 'isActive must be true or false');
    }
    update.isActive = isActive;
  }

  if (Object.keys(update).length === 0) {
    throw new ApiError(400, 'Nothing to update. Send role and/or isActive');
  }

  const user = await User.findByIdAndUpdate(req.params.id, update, {
    new: true,
    runValidators: true,
  });
  if (!user) throw new ApiError(404, 'User not found');

  res.status(200).json({ status: 'success', data: { user } });
});

module.exports = { getOverview, getToday, getRevenue, getOccupancy, getUsers, updateUser };