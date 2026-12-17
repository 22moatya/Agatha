const express = require('express');
const {
  createCheckout,
  kashierReturn,
  kashierWebhook,
  getBookingPayments,
  collectBalance,
  listPayments,
  markRefunded,
} = require('../controllers/payment.controller');
const { protect } = require('../middlewares/auth.middleware');
const { restrictTo } = require('../middlewares/role.middleware');
const { checkoutLimiter } = require('../middlewares/rateLimiter');

const router = express.Router();

// Kashier بيكلم المسارين دول (من غير token، والأمان من التوقيع)
router.get('/kashier/return', kashierReturn);
router.post('/kashier/webhook', kashierWebhook);

// كل اللي تحت محتاج تسجيل دخول
router.use(protect);

router.post('/checkout', checkoutLimiter, createCheckout);
router.get('/booking/:bookingId', getBookingPayments);
router.patch(
  '/booking/:bookingId/collect-balance',
  restrictTo('admin', 'staff'),
  collectBalance
);
router.get('/', restrictTo('admin', 'staff'), listPayments);
router.patch('/:id/mark-refunded', restrictTo('admin'), markRefunded);

module.exports = router;