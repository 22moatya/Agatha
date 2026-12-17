const Review = require('../models/review.model');
const Booking = require('../models/booking.model');
const Room = require('../models/room.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const pick = require('../utils/pick');

// POST /api/v1/reviews
const createReview = catchAsync(async (req, res) => {
  const { bookingId, rating, comment } = req.body;

  if (!bookingId) throw new ApiError(400, 'bookingId is required');

  const booking = await Booking.findById(bookingId);

  // لو الحجز مش بتاعه نرجع 404 عشان مانكشفش حجوزات الغير
  if (!booking || !booking.user.equals(req.user._id)) {
    throw new ApiError(404, 'Booking not found');
  }

  if (booking.status !== 'checked_out') {
    throw new ApiError(400, 'You can only review a room after your stay is completed');
  }

  const exists = await Review.exists({ booking: booking._id });
  if (exists) throw new ApiError(409, 'You have already reviewed this booking');

  const review = await Review.create({
    user: req.user._id,
    room: booking.room,
    booking: booking._id,
    rating,
    comment,
  });

  await Review.calcRatings(review.room);
  await review.populate('user', 'name');

  res.status(201).json({ status: 'success', data: { review } });
});

// GET /api/v1/reviews/room/:roomId?page=1&limit=10
const getRoomReviews = catchAsync(async (req, res) => {
  const room = await Room.findById(req.params.roomId).select(
    'name ratingsAverage ratingsCount'
  );
  if (!room) throw new ApiError(404, 'Room not found');

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

  const [reviews, total] = await Promise.all([
    Review.find({ room: room._id })
      .populate('user', 'name')
      .sort('-createdAt')
      .skip((page - 1) * limit)
      .limit(limit),
    Review.countDocuments({ room: room._id }),
  ]);

  res.status(200).json({
    status: 'success',
    results: reviews.length,
    total,
    page,
    pages: Math.ceil(total / limit),
    ratingsAverage: room.ratingsAverage,
    ratingsCount: room.ratingsCount,
    data: { reviews },
  });
});

// GET /api/v1/reviews/my
const getMyReviews = catchAsync(async (req, res) => {
  const reviews = await Review.find({ user: req.user._id })
    .populate('room', 'name roomNumber')
    .sort('-createdAt');

  res.status(200).json({
    status: 'success',
    results: reviews.length,
    data: { reviews },
  });
});

// PATCH /api/v1/reviews/:id   (صاحب التقييم بس)
const updateReview = catchAsync(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) throw new ApiError(404, 'Review not found');

  if (!review.user.equals(req.user._id)) {
    throw new ApiError(403, 'You can only edit your own reviews');
  }

  Object.assign(review, pick(req.body, ['rating', 'comment']));
  await review.save();

  await Review.calcRatings(review.room);

  res.status(200).json({ status: 'success', data: { review } });
});

// DELETE /api/v1/reviews/:id   (صاحب التقييم أو الأدمن)
const deleteReview = catchAsync(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) throw new ApiError(404, 'Review not found');

  const isOwner = review.user.equals(req.user._id);
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to delete this review');
  }

  await review.deleteOne();
  await Review.calcRatings(review.room);

  res.status(204).send();
});

module.exports = {
  createReview,
  getRoomReviews,
  getMyReviews,
  updateReview,
  deleteReview,
};