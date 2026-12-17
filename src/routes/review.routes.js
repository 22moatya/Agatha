const express = require('express');
const {
  createReview,
  getRoomReviews,
  getMyReviews,
  updateReview,
  deleteReview,
} = require('../controllers/review.controller');
const { protect } = require('../middlewares/auth.middleware');

const router = express.Router();

// عام (من غير تسجيل دخول)
router.get('/room/:roomId', getRoomReviews);

// كل اللي تحت محتاج تسجيل دخول
router.use(protect);

router.post('/', createReview);
router.get('/my', getMyReviews);
router.patch('/:id', updateReview);
router.delete('/:id', deleteReview);

module.exports = router;