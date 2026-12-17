const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const routes = require('./routes');
const { notFound, errorHandler } = require('./middlewares/error.middleware');
const { apiLimiter } = require('./middlewares/rateLimiter');
const sanitize = require('./middlewares/sanitize.middleware');
const ApiError = require('./utils/ApiError');
const { nodeEnv, corsOrigins, trustProxy } = require('./config/env');

const app = express();

// لما السيرفر يبقى ورا proxy، عشان نعرف الـ IP الحقيقي للزائر
if (trustProxy) app.set('trust proxy', trustProxy);

app.use(morgan(nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(helmet());

app.use(
  cors({
    origin: (origin, callback) => {
      // من غير Origin = طلبات مش من متصفح (Postman, Kashier, سيرفر لسيرفر)
      if (!origin || corsOrigins.includes(origin)) return callback(null, true);
      callback(new ApiError(403, 'Origin not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  })
);

app.use(express.json({ limit: '10kb' }));
app.use(sanitize);

app.use('/api', apiLimiter);
app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;