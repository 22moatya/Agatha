const ApiError = require('../utils/ApiError');
const { nodeEnv } = require('../config/env');

// تحويل أخطاء Mongoose لأخطاء مفهومة
const handleCastError = (err) =>
  new ApiError(400, `Invalid ${err.path}: ${err.value}`);

const handleDuplicateKey = (err) => {
  const field = Object.keys(err.keyValue)[0];
  return new ApiError(409, `${field} already exists`);
};

const handleValidationError = (err) => {
  const messages = Object.values(err.errors).map((e) => e.message);
  return new ApiError(400, messages.join(', '));
};

const notFound = (req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.originalUrl}`));
};

const errorHandler = (err, req, res, next) => {
  let error = err;

  if (err.type === 'entity.parse.failed') error = new ApiError(400, 'Invalid JSON in request body');
  if (err.type === 'entity.too.large') error = new ApiError(413, 'Request body is too large');
  if (err.name === 'CastError') error = handleCastError(err);
  if (err.code === 11000) error = handleDuplicateKey(err);
  if (err.name === 'ValidationError') error = handleValidationError(err);
  if (err.name === 'JsonWebTokenError') error = new ApiError(401, 'Invalid token');
  if (err.name === 'TokenExpiredError') error = new ApiError(401, 'Token expired');

  // أي خطأ مش متوقع لازم يتسجّل، وإلا مش هتعرف إيه اللي بوظ في الإنتاج
  if (!error.isOperational) console.error('Unexpected error:', err);

  const statusCode = error.statusCode || 500;
  const response = {
    status: error.status || 'error',
    message: error.isOperational ? error.message : 'Something went wrong',
  };

  if (nodeEnv === 'development') {
    response.stack = err.stack;
    if (!error.isOperational) response.message = err.message;
  }

  res.status(statusCode).json(response);
};

module.exports = { notFound, errorHandler };