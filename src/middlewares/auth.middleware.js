const jwt = require('jsonwebtoken');
const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { jwtSecret } = require('../config/env');

const protect = catchAsync(async (req, res, next) => {
  let token;

  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new ApiError(401, 'You are not logged in. Please log in to continue');
  }

  const decoded = jwt.verify(token, jwtSecret);

  const user = await User.findById(decoded.id).select('+passwordChangedAt');
  if (!user) {
    throw new ApiError(401, 'The user belonging to this token no longer exists');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'This account has been deactivated');
  }

  if (user.changedPasswordAfter(decoded.iat)) {
    throw new ApiError(401, 'Password was changed recently. Please log in again');
  }

  req.user = user;
  next();
});

module.exports = { protect };