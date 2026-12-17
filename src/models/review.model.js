const mongoose = require('mongoose');
const Room = require('./room.model');

const reviewSchema = new mongoose.Schema(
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
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating must be at most 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Rating must be a whole number',
      },
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [1000, 'Comment must be at most 1000 characters'],
    },
  },
  { timestamps: true }
);

// تقييم واحد لكل حجز
reviewSchema.index({ booking: 1 }, { unique: true });
reviewSchema.index({ room: 1, createdAt: -1 });
reviewSchema.index({ user: 1, createdAt: -1 });

// بيحسب متوسط وعدد تقييمات غرفة ويحدّثهم في موديل Room
reviewSchema.statics.calcRatings = async function (roomId) {
  const [stats] = await this.aggregate([
    { $match: { room: roomId } },
    { $group: { _id: '$room', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);

  await Room.findByIdAndUpdate(roomId, {
    ratingsAverage: stats ? Math.round(stats.avg * 10) / 10 : 0,
    ratingsCount: stats ? stats.count : 0,
  });
};

module.exports = mongoose.model('Review', reviewSchema);