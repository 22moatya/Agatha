const mongoose = require('mongoose');

const STATUSES = ['pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled'];
// الحالات اللي بتحجز الغرفة فعلاً
const ACTIVE_STATUSES = ['pending', 'confirmed', 'checked_in'];

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      required: true,
    },
    checkIn: {
      type: Date,
      required: [true, 'Check-in date is required'],
    },
    checkOut: {
      type: Date,
      required: [true, 'Check-out date is required'],
      validate: {
        validator: function (value) {
          return value > this.checkIn;
        },
        message: 'Check-out must be after check-in',
      },
    },
    guests: {
      type: Number,
      required: [true, 'Number of guests is required'],
      min: [1, 'At least 1 guest is required'],
    },
    nights: {
      type: Number,
      required: true,
      min: 1,
    },
    // سعر الليلة وقت الحجز (لو السعر اتغير بعدين، الحجز القديم مايتأثرش)
    pricePerNight: {
      type: Number,
      required: true,
      min: 0,
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    // العربون (بيتدفع أونلاين) والباقي (بيتدفع في الفندق)
    depositAmount: { type: Number, min: 0 },
    remainingAmount: { type: Number, min: 0 },
    status: {
      type: String,
      enum: STATUSES,
      default: 'pending',
    },
    // unpaid ← deposit_paid (العربون اتدفع) ← paid (الباقي اتدفع في الفندق)
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'deposit_paid', 'paid', 'refunded'],
      default: 'unpaid',
    },
    // الحجز المبدئي بيحجز الغرفة لحد الوقت ده بس، ولو العربون ماتدفعش بيتلغي
    holdExpiresAt: Date,
    balancePaidAt: Date,
    balanceCollectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    specialRequests: {
      type: String,
      trim: true,
      maxlength: [500, 'Special requests must be at most 500 characters'],
    },
    cancelledAt: Date,
  },
  { timestamps: true }
);

bookingSchema.index({ room: 1, checkIn: 1, checkOut: 1 });
bookingSchema.index({ user: 1, createdAt: -1 });
bookingSchema.index({ status: 1, paymentStatus: 1, holdExpiresAt: 1 });

// فلتر الحجوزات اللي بتتداخل مع فترة معينة وبتحجز الغرفة فعلاً
bookingSchema.statics.overlapFilter = function (checkIn, checkOut) {
  return {
    checkIn: { $lt: checkOut },
    checkOut: { $gt: checkIn },
    $or: [
      { status: { $in: ['confirmed', 'checked_in'] } },
      // حجز لسه مستني العربون، بيحجز الغرفة طول ما المهلة سارية
      { status: 'pending', holdExpiresAt: { $gt: new Date() } },
    ],
  };
};

const Booking = mongoose.model('Booking', bookingSchema);

module.exports = Booking;
module.exports.STATUSES = STATUSES;
module.exports.ACTIVE_STATUSES = ACTIVE_STATUSES;