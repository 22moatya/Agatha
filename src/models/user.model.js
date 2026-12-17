const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const RESET_TOKEN_MINUTES = 15;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [50, 'Name must be at most 50 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    phone: {
      type: String,
      trim: true,
    },
    role: {
      type: String,
      enum: ['guest', 'staff', 'admin'],
      default: 'guest',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // أي JWT اتصدر قبل التاريخ ده بيتبطل
    passwordChangedAt: { type: Date, select: false },
    // نسخة مشفّرة من توكن الاسترجاع (مش التوكن نفسه)
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

// تشفير الباسورد قبل الحفظ (لو اتغير بس)
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  this.password = await bcrypt.hash(this.password, 12);

  // ثانية قبل الآن، عشان التوكن الجديد اللي بيتصدر بعدها مايتبطلش
  if (!this.isNew) this.passwordChangedAt = new Date(Date.now() - 1000);
});

// مقارنة الباسورد المكتوب بالمشفّر
userSchema.methods.comparePassword = function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// هل الباسورد اتغير بعد ما التوكن ده اتصدر؟
userSchema.methods.changedPasswordAfter = function (jwtIssuedAt) {
  if (!this.passwordChangedAt) return false;
  return Math.floor(this.passwordChangedAt.getTime() / 1000) > jwtIssuedAt;
};

// بيعمل توكن استرجاع: يرجّع الأصلي (للإيميل) ويخزّن المشفّر
userSchema.methods.createPasswordResetToken = function () {
  const token = crypto.randomBytes(32).toString('hex');

  this.passwordResetToken = crypto.createHash('sha256').update(token).digest('hex');
  this.passwordResetExpires = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000);

  return token;
};

const User = mongoose.model('User', userSchema);

module.exports = User;
module.exports.RESET_TOKEN_MINUTES = RESET_TOKEN_MINUTES;