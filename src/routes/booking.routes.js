const express = require('express');
const {
  checkAvailability,
  createBooking,
  getMyBookings,
  getAllBookings,
  getBooking,
  cancelBooking,
  updateBookingStatus,
} = require('../controllers/booking.controller');
const { protect } = require('../middlewares/auth.middleware');
const { restrictTo } = require('../middlewares/role.middleware');

const router = express.Router();

// عام (من غير تسجيل دخول)
router.get('/availability', checkAvailability);

// كل اللي تحت محتاج تسجيل دخول
router.use(protect);

router.post('/', createBooking);
router.get('/my', getMyBookings);
router.get('/', restrictTo('admin', 'staff'), getAllBookings);

router.get('/:id', getBooking);
router.patch('/:id/cancel', cancelBooking);
router.patch('/:id/status', restrictTo('admin', 'staff'), updateBookingStatus);

module.exports = router;