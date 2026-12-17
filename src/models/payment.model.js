const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    provider: { type: String, default: 'kashier' },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'EGP' },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'expired', 'refunded'],
      default: 'pending',
    },
    sessionId: String,
    sessionUrl: String,
    expiresAt: Date,
    transactionId: String,
    maskedCard: String,
    paidAt: Date,
    refundedAt: Date,
    // فلوس اتدفعت بس الحجز ماتأكدش (مثلاً اتلغى قبلها). محتاجة مراجعة واسترجاع يدوي
    needsRefund: { type: Boolean, default: false },
  },
  { timestamps: true }
);

paymentSchema.index({ booking: 1, status: 1 });
paymentSchema.index({ transactionId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Payment', paymentSchema);