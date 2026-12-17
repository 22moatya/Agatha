require('dotenv').config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

const required = ['MONGO_URI', 'JWT_SECRET'];
if (isProd) {
  required.push(
    'BACKEND_URL',
    'FRONTEND_URL',
    'KASHIER_MERCHANT_ID',
    'KASHIER_API_KEY',
    'KASHIER_SECRET_KEY',
    'SMTP_HOST',
    'SMTP_USER',
    'SMTP_PASS'
  );
}

const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
}

// مفتاح JWT ضعيف = أي حد يقدر يزوّر توكن أدمن
const jwtSecret = process.env.JWT_SECRET;
if (jwtSecret.length < 32 || /change_this/i.test(jwtSecret)) {
  if (isProd) {
    throw new Error('JWT_SECRET is too weak. Use at least 32 random characters');
  }
  console.warn('⚠️  JWT_SECRET is weak. Generate a strong one before deploying');
}

const port = process.env.PORT || 5000;
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const backendUrl = process.env.BACKEND_URL || `http://127.0.0.1:${port}`;

if (isProd && !backendUrl.startsWith('https://')) {
  throw new Error('BACKEND_URL must use https in production');
}

const depositPercent = Number(process.env.DEPOSIT_PERCENT) || 30;
if (depositPercent < 1 || depositPercent > 100) {
  throw new Error('DEPOSIT_PERCENT must be between 1 and 100');
}

module.exports = {
  nodeEnv,
  port,
  mongoUri: process.env.MONGO_URI,
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  backendUrl,
  frontendUrl,

  // الدومينات المسموح لها تكلم الـ API من المتصفح (مفصولة بفاصلة)
  corsOrigins: (process.env.CORS_ORIGINS || frontendUrl)
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean),

  // عدد الـ proxies قدام السيرفر (1 على Render/Railway/Nginx، و0 لو مفيش)
  trustProxy: Number(process.env.TRUST_PROXY) || 0,

  depositPercent,
  holdMinutes: Number(process.env.BOOKING_HOLD_MINUTES) || 30,

  kashier: {
    mode: process.env.KASHIER_MODE === 'live' ? 'live' : 'test',
    merchantId: process.env.KASHIER_MERCHANT_ID,
    apiKey: process.env.KASHIER_API_KEY,
    secretKey: process.env.KASHIER_SECRET_KEY,
  },
    email: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 465,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
  },
    cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },
    hotel: {
    name: process.env.HOTEL_NAME || 'Our Hotel',
    phone: process.env.HOTEL_PHONE,
    // اختياري: إيميل الفندق اللي بيستقبل إشعار بكل حجز جديد
    notifyEmail: process.env.HOTEL_NOTIFY_EMAIL,
  },
};

