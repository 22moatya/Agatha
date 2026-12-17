const mongoose = require('mongoose');

const amenitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Amenity name is required'],
      unique: true,
      trim: true,
      maxlength: [50, 'Name must be at most 50 characters'],
    },
    icon: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'Description must be at most 200 characters'],
    },
    category: {
      type: String,
      enum: ['room', 'hotel'],
      default: 'room',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Amenity', amenitySchema);