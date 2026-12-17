const mongoose = require('mongoose');

const roomSchema = new mongoose.Schema(
  {
    roomNumber: {
      type: String,
      required: [true, 'Room number is required'],
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Room name is required'],
      trim: true,
      maxlength: [100, 'Name must be at most 100 characters'],
    },
    type: {
      type: String,
      required: [true, 'Room type is required'],
      enum: {
        values: ['single', 'double', 'twin', 'family', 'deluxe', 'suite'],
        message: 'Invalid room type',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description must be at most 1000 characters'],
    },
    pricePerNight: {
      type: Number,
      required: [true, 'Price per night is required'],
      min: [0, 'Price cannot be negative'],
    },
    capacity: {
      type: Number,
      required: [true, 'Capacity is required'],
      min: [1, 'Capacity must be at least 1'],
      max: [10, 'Capacity must be at most 10'],
    },
    size: {
      type: Number, // بالمتر المربع
      min: [5, 'Size is too small'],
    },
    floor: {
      type: Number,
      min: 0,
    },
        // كل صورة: الرابط + المعرّف عند Cloudinary (لازم عشان نقدر نمسحها)
    images: {
      type: [
        {
          url: { type: String, required: true },
          publicId: { type: String, required: true },
        },
      ],
      default: [],
    },
    amenities: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Amenity' }],
    status: {
      type: String,
      enum: ['available', 'maintenance'],
      default: 'available',
    },
    // هتتحدث تلقائياً لما نعمل موديول التقييمات
    ratingsAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
      set: (v) => Math.round(v * 10) / 10,
    },
    ratingsCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

roomSchema.index({ pricePerNight: 1, capacity: 1 });

module.exports = mongoose.model('Room', roomSchema);