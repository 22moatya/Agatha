const User = require('../models/user.model');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const generateToken = require('../utils/generateToken');
const crypto = require('crypto');
const { frontendUrl } = require('../config/env');
const sendEmail = require('../utils/sendEmail');
const { resetPasswordEmail } = require('../utils/emailTemplates');


// POST /api/v1/auth/register
const register = catchAsync(async (req, res) => {
  const { name, email, password, phone } = req.body;

   if (!name || !email || !password) {
    throw new ApiError(400, 'Name, email and password are required');
  }

  if (
    [name, email, password].some((v) => typeof v !== 'string') ||
    (phone !== undefined && typeof phone !== 'string')
  ) {
    throw new ApiError(400, 'name, email, password and phone must be text');
  }

  // bcrypt بيتجاهل أي حاجة بعد أول 72 بايت
  if (password.length > 72) {
    throw new ApiError(400, 'Password must be at most 72 characters');
  }
  const exists = await User.findOne({ email });
  if (exists) throw new ApiError(409, 'Email already registered');

  // role مش بنخده من الـ body عشان محدش يسجّل نفسه admin
  const user = await User.create({ name, email, password, phone });

  const token = generateToken(user._id);
  user.password = undefined;

  res.status(201).json({
    status: 'success',
    token,
    data: { user },
  });
});

// POST /api/v1/auth/login
const login = catchAsync(async (req, res) => {
  const { email, password } = req.body;

    if (!email || !password) {
    throw new ApiError(400, 'Email and password are required');
  }

  if (typeof email !== 'string' || typeof password !== 'string') {
    throw new ApiError(400, 'Email and password must be text');
  }

  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'This account has been deactivated');
  }

  const token = generateToken(user._id);
  user.password = undefined;

  res.status(200).json({
    status: 'success',
    token,
    data: { user },
  });
});

// GET /api/v1/auth/me
const getMe = catchAsync(async (req, res) => {
  res.status(200).json({
    status: 'success',
    data: { user: req.user },
  });
});

const validateNewPassword = (password) => {
  if (typeof password !== 'string') throw new ApiError(400, 'Password must be text');
  if (password.length < 8) throw new ApiError(400, 'Password must be at least 8 characters');
  if (password.length > 72) throw new ApiError(400, 'Password must be at most 72 characters');
};

// POST /api/v1/auth/forgot-password   { "email": "..." }
const forgotPassword = catchAsync(async (req, res) => {
  const { email } = req.body;

  if (typeof email !== 'string' || !email.trim()) {
    throw new ApiError(400, 'A valid email is required');
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() });

  if (user && user.isActive) {
    const token = user.createPasswordResetToken();
    await user.save({ validateBeforeSave: false });

    const url = `${frontendUrl}/reset-password?token=${token}`;

    // مانستناش الإرسال، عشان وقت الرد مايكشفش هل الإيميل مسجّل ولا لأ
    sendEmail({
      to: user.email,
      ...resetPasswordEmail({
        name: user.name,
        url,
        minutes: User.RESET_TOKEN_MINUTES,
      }),
    }).catch(async (err) => {
      console.error('Password reset email failed:', err.message);
      await User.updateOne(
        { _id: user._id },
        { $unset: { passwordResetToken: 1, passwordResetExpires: 1 } }
      );
    });
  }

  // نفس الرد دايماً
  res.status(200).json({
    status: 'success',
    message: 'If an account exists for this email, a password reset link has been sent',
  });
});

// POST /api/v1/auth/reset-password   { "token": "...", "password": "..." }
const resetPassword = catchAsync(async (req, res) => {
  const { token, password } = req.body;

  if (typeof token !== 'string' || !token) {
    throw new ApiError(400, 'Reset token is required');
  }
  validateNewPassword(password);

  const hashed = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    passwordResetToken: hashed,
    passwordResetExpires: { $gt: new Date() },
  });

  if (!user) throw new ApiError(400, 'Reset link is invalid or has expired');
  if (!user.isActive) throw new ApiError(403, 'This account has been deactivated');

  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  user.password = undefined;

  res.status(200).json({
    status: 'success',
    token: generateToken(user._id),
    message: 'Password has been reset successfully',
  });
});

// PATCH /api/v1/auth/change-password   { "currentPassword": "...", "newPassword": "..." }
const changePassword = catchAsync(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (typeof currentPassword !== 'string' || !currentPassword) {
    throw new ApiError(400, 'Current password is required');
  }
  validateNewPassword(newPassword);

  if (newPassword === currentPassword) {
    throw new ApiError(400, 'New password must be different from the current one');
  }

  const user = await User.findById(req.user._id).select('+password');

  if (!(await user.comparePassword(currentPassword))) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.password = newPassword;
  await user.save();

  user.password = undefined;

  res.status(200).json({
    status: 'success',
    token: generateToken(user._id),
    message: 'Password changed successfully',
  });
});


module.exports = {
  register,
  login,
  getMe,
  forgotPassword,
  resetPassword,
  changePassword,
};