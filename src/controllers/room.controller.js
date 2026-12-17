const Room = require('../models/room.model');
const Booking = require('../models/booking.model');
const Amenity = require('../models/amenity.model');
const Review = require('../models/review.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const pick = require('../utils/pick');
const {
  uploadImage,
  deleteImage,
  deleteImages,
} = require('../services/cloudinary.service');

const MAX_IMAGES = 10;

const ALLOWED = [
  'roomNumber',
  'name',
  'type',
  'description',
  'pricePerNight',
  'capacity',
  'size',
  'floor',
  'amenities',
  'status',
];

const SORT_FIELDS = ['pricePerNight', 'capacity', 'createdAt', 'ratingsAverage'];

const toNumber = (value, field) => {
  const num = Number(value);
  if (Number.isNaN(num)) throw new ApiError(400, `${field} must be a number`);
  return num;
};

// بيتأكد إن كل المرافق المبعوتة موجودة فعلاً
const assertAmenitiesExist = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const count = await Amenity.countDocuments({ _id: { $in: ids } });
  if (count !== new Set(ids.map(String)).size) {
    throw new ApiError(400, 'One or more amenities do not exist');
  }
};

// بيحوّل المرافق لمصفوفة، سواء جت كمصفوفة، أو نص "id1,id2"، أو JSON نصي '["id1","id2"]'
// (في form-data لو بعتّ مرفق واحد بس بيوصل نص مش مصفوفة)
const parseList = (value) => {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value !== 'string') return value; // نسيب الـ validation يرفضه

  const text = value.trim();
  if (!text) return [];

  if (text.startsWith('[')) {
    try {
      return parseList(JSON.parse(text));
    } catch {
      throw new ApiError(400, 'amenities must be a valid list');
    }
  }

  return text.split(',').map((v) => v.trim()).filter(Boolean);
};

// بيرفع كل الصور، ولو واحدة فشلت بيمسح اللي اترفع ويرمي الخطأ
const uploadAll = async (files) => {
  const results = await Promise.allSettled(files.map((file) => uploadImage(file.buffer)));
  const uploaded = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  const failed = results.find((r) => r.status === 'rejected');

  if (failed) {
    await deleteImages(uploaded.map((image) => image.publicId));
    throw failed.reason;
  }

  return uploaded;
};


// GET /api/v1/rooms?type=suite&minPrice=500&maxPrice=2000&capacity=2&amenities=id1,id2&sort=-pricePerNight&page=1&limit=10
const getRooms = catchAsync(async (req, res) => {
  const { type, minPrice, maxPrice, capacity, amenities } = req.query;

  // الزائر يشوف الغرف المتاحة بس (مش اللي تحت الصيانة)
  const filter = { status: 'available' };

  if (type) filter.type = String(type);

  if (minPrice || maxPrice) {
    filter.pricePerNight = {};
    if (minPrice) filter.pricePerNight.$gte = toNumber(minPrice, 'minPrice');
    if (maxPrice) filter.pricePerNight.$lte = toNumber(maxPrice, 'maxPrice');
  }

  if (capacity) filter.capacity = { $gte: toNumber(capacity, 'capacity') };

  if (amenities) {
    filter.amenities = { $all: String(amenities).split(',') };
  }

  let sort = '-createdAt';
  if (req.query.sort) {
    sort = String(req.query.sort);
    if (!SORT_FIELDS.includes(sort.replace(/^-/, ''))) {
      throw new ApiError(400, `Sort must be one of: ${SORT_FIELDS.join(', ')}`);
    }
  }

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);

  const [rooms, total] = await Promise.all([
    Room.find(filter)
      .populate('amenities', 'name icon')
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit),
    Room.countDocuments(filter),
  ]);

  res.status(200).json({
    status: 'success',
    results: rooms.length,
    total,
    page,
    pages: Math.ceil(total / limit),
    data: { rooms },
  });
});

// GET /api/v1/rooms/:id
const getRoom = catchAsync(async (req, res) => {
  const room = await Room.findById(req.params.id).populate(
    'amenities',
    'name icon category'
  );
  if (!room) throw new ApiError(404, 'Room not found');

  res.status(200).json({ status: 'success', data: { room } });
});

// POST /api/v1/rooms
// JSON من غير صور، أو form-data (بيانات الغرفة + الصور في الحقل "images")
const createRoom = catchAsync(async (req, res) => {
  const files = req.files || [];
  const data = pick(req.body, ALLOWED);

  if (data.amenities !== undefined) data.amenities = parseList(data.amenities);

  // 1) نتأكد إن بيانات الغرفة سليمة قبل ما نرفع أي صورة
  const room = new Room(data);
  await room.validate();

  if (await Room.exists({ roomNumber: room.roomNumber })) {
    throw new ApiError(409, 'roomNumber already exists');
  }
  await assertAmenitiesExist(data.amenities);

  // 2) نرفع الصور
  const uploaded = files.length > 0 ? await uploadAll(files) : [];

  // 3) نحفظ، ولو فشل نمسح الصور اللي اترفعت
  try {
    room.images = uploaded;
    await room.save();
  } catch (err) {
    await deleteImages(uploaded.map((image) => image.publicId));
    throw err;
  }

  res.status(201).json({ status: 'success', data: { room } });
});

// PATCH /api/v1/rooms/:id
const updateRoom = catchAsync(async (req, res) => {
  const data = pick(req.body, ALLOWED);
  await assertAmenitiesExist(data.amenities);

  const room = await Room.findByIdAndUpdate(req.params.id, data, {
    new: true,
    runValidators: true,
  }).populate('amenities', 'name icon');

  if (!room) throw new ApiError(404, 'Room not found');

  res.status(200).json({ status: 'success', data: { room } });
});

// DELETE /api/v1/rooms/:id
const deleteRoom = catchAsync(async (req, res) => {
  const hasActiveBookings = await Booking.exists({
    room: req.params.id,
    status: { $in: Booking.ACTIVE_STATUSES },
    checkOut: { $gt: new Date() },
  });

  if (hasActiveBookings) {
    throw new ApiError(
      409,
      'Cannot delete a room that has active or upcoming bookings'
    );
  }

    const room = await Room.findByIdAndDelete(req.params.id);
  if (!room) throw new ApiError(404, 'Room not found');

    // امسح تقييمات وصور الغرفة المحذوفة
  await Review.deleteMany({ room: room._id });
  await deleteImages(room.images.map((image) => image.publicId));

  res.status(204).send();
});

// POST /api/v1/rooms/:id/images   (form-data، الحقل اسمه "images")
const addRoomImages = catchAsync(async (req, res) => {
  const files = req.files || [];
  if (files.length === 0) {
    throw new ApiError(400, 'Please attach at least one image in the "images" field');
  }

  const room = await Room.findById(req.params.id).select('images');
  if (!room) throw new ApiError(404, 'Room not found');

  if (room.images.length + files.length > MAX_IMAGES) {
    throw new ApiError(
      400,
      `A room can have at most ${MAX_IMAGES} images (it has ${room.images.length} now)`
    );
  }

  const uploaded = await uploadAll(files);

  let updated;
  try {
    updated = await Room.findByIdAndUpdate(
      room._id,
      { $push: { images: { $each: uploaded } } },
      { new: true }
    );
  } catch (err) {
    await deleteImages(uploaded.map((image) => image.publicId));
    throw err;
  }

  if (!updated) {
    await deleteImages(uploaded.map((image) => image.publicId));
    throw new ApiError(404, 'Room not found');
  }

  res.status(201).json({ status: 'success', data: { images: updated.images } });
});

// PATCH /api/v1/rooms/:id/images/:imageId/cover
const setCoverImage = catchAsync(async (req, res) => {
  const room = await Room.findById(req.params.id).select('images');
  if (!room) throw new ApiError(404, 'Room not found');

  const image = room.images.id(req.params.imageId);
  if (!image) throw new ApiError(404, 'Image not found');

  const reordered = [
    image.toObject(),
    ...room.images.filter((i) => !i._id.equals(image._id)).map((i) => i.toObject()),
  ];

  await Room.updateOne({ _id: room._id }, { $set: { images: reordered } });

  res.status(200).json({ status: 'success', data: { images: reordered } });
});

// DELETE /api/v1/rooms/:id/images/:imageId
const removeRoomImage = catchAsync(async (req, res) => {
  const room = await Room.findById(req.params.id).select('images');
  if (!room) throw new ApiError(404, 'Room not found');

  const image = room.images.id(req.params.imageId);
  if (!image) throw new ApiError(404, 'Image not found');

  await Room.updateOne({ _id: room._id }, { $pull: { images: { _id: image._id } } });
  await deleteImage(image.publicId);

  res.status(204).send();
});


module.exports = {
  getRooms,
  getRoom,
  createRoom,
  updateRoom,
  deleteRoom,
  addRoomImages,
  setCoverImage,
  removeRoomImage,
};