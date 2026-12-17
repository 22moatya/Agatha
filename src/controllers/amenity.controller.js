const Amenity = require('../models/amenity.model');
const Room = require('../models/room.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const pick = require('../utils/pick');

const ALLOWED = ['name', 'icon', 'description', 'category'];

// GET /api/v1/amenities?category=room
const getAmenities = catchAsync(async (req, res) => {
  const filter = {};
  if (req.query.category) filter.category = String(req.query.category);

  const amenities = await Amenity.find(filter).sort('name');

  res.status(200).json({
    status: 'success',
    results: amenities.length,
    data: { amenities },
  });
});

// POST /api/v1/amenities
const createAmenity = catchAsync(async (req, res) => {
  const amenity = await Amenity.create(pick(req.body, ALLOWED));

  res.status(201).json({ status: 'success', data: { amenity } });
});

// PATCH /api/v1/amenities/:id
const updateAmenity = catchAsync(async (req, res) => {
  const amenity = await Amenity.findByIdAndUpdate(
    req.params.id,
    pick(req.body, ALLOWED),
    { new: true, runValidators: true }
  );

  if (!amenity) throw new ApiError(404, 'Amenity not found');

  res.status(200).json({ status: 'success', data: { amenity } });
});

// DELETE /api/v1/amenities/:id
const deleteAmenity = catchAsync(async (req, res) => {
  const amenity = await Amenity.findByIdAndDelete(req.params.id);
  if (!amenity) throw new ApiError(404, 'Amenity not found');

  // شيل المرفق من كل الغرف اللي كانت بتستخدمه
  await Room.updateMany(
    { amenities: amenity._id },
    { $pull: { amenities: amenity._id } }
  );

  res.status(204).send();
});

module.exports = { getAmenities, createAmenity, updateAmenity, deleteAmenity };