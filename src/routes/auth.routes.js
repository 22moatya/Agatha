const express = require('express');
const {
  register,
  login,
  getMe,
  forgotPassword,
  resetPassword,
  changePassword,
} = require('../controllers/auth.controller');
const { protect } = require('../middlewares/auth.middleware');
const {
  loginLimiter,
  registerLimiter,
  forgotPasswordLimiter,
} = require('../middlewares/rateLimiter');

const router = express.Router();

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);

router.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
router.post('/reset-password', loginLimiter, resetPassword);

router.get('/me', protect, getMe);
router.patch('/change-password', protect, loginLimiter, changePassword);

module.exports = router;