const express = require('express');

const router = express.Router();
const authRoutes = require('./auth.routes');
const roomRoutes = require('./room.routes');
const amenityRoutes = require('./amenity.routes');
const bookingRoutes = require('./booking.routes');
const reviewRoutes = require('./review.routes');
const paymentRoutes = require('./payment.routes');
const adminRoutes = require('./admin.routes');

router.get('/health', (req, res) => {
  res.json({ status: 'success', message: 'Hotel API is running' });
});

router.use('/auth', authRoutes);
router.use('/rooms', roomRoutes);
router.use('/amenities', amenityRoutes);
router.use('/bookings', bookingRoutes);
router.use('/reviews', reviewRoutes);
router.use('/payments', paymentRoutes);
router.use('/admin', adminRoutes);

module.exports = router;