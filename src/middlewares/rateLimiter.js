const rateLimit = require('express-rate-limit');
const ApiError = require('../utils/ApiError');

const build = (options) =>
  rateLimit({
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next) => next(new ApiError(429, options.message)),
    ...options,
  });

// حد عام لكل الـ API (مسارات Kashier مستثناة، لأن أمانها من التوقيع)
const apiLimiter = build({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  message: 'Too many requests. Please try again later',
  skip: (req) => req.originalUrl.startsWith('/api/v1/payments/kashier/'),
});

// تسجيل الدخول: بيحسب المحاولات الفاشلة بس
const loginLimiter = build({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts. Please try again in 15 minutes',
});

// إنشاء الحسابات
const registerLimiter = build({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  message: 'Too many accounts created from this IP. Please try again later',
});

// بدء الدفع (كل طلب بيعمل جلسة عند Kashier)
const checkoutLimiter = build({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Too many payment attempts. Please try again later',
});

// طلبات استرجاع كلمة السر (كل طلب ممكن يبعت إيميل)
const forgotPasswordLimiter = build({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: 'Too many password reset requests. Please try again later',
});

module.exports = {
  apiLimiter,
  loginLimiter,
  registerLimiter,
  checkoutLimiter,
  forgotPasswordLimiter,
};