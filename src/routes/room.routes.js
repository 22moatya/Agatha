const express = require('express');
const {
  getRooms,
  getRoom,
  createRoom,
  updateRoom,
  deleteRoom,
  addRoomImages,
  setCoverImage,
  removeRoomImage,
} = require('../controllers/room.controller');
const sanitize = require('../middlewares/sanitize.middleware');
const { protect } = require('../middlewares/auth.middleware');
const { restrictTo } = require('../middlewares/role.middleware');
const { uploadRoomImages } = require('../middlewares/upload.middleware');

const router = express.Router();

router.get('/', getRooms);
router.get('/:id', getRoom);

router.post('/', protect, restrictTo('admin'), uploadRoomImages, sanitize, createRoom);router.patch('/:id', protect, restrictTo('admin', 'staff'), updateRoom);
router.delete('/:id', protect, restrictTo('admin'), deleteRoom);

// الصور: protect الأول، فمحدش مسجّل دخول يقدر يرفع ملفات للذاكرة
router.post('/:id/images', protect, restrictTo('admin'), uploadRoomImages, addRoomImages);
router.patch('/:id/images/:imageId/cover', protect, restrictTo('admin'), setCoverImage);
router.delete('/:id/images/:imageId', protect, restrictTo('admin'), removeRoomImage);

module.exports = router;