const Booking = require('../models/booking.model');
const sendEmail = require('../utils/sendEmail');
const {
  bookingConfirmedEmail,
  bookingCancelledEmail,
  bookingExpiredEmail,
  newBookingStaffEmail,
} = require('../utils/emailTemplates');
const { hotel } = require('../config/env');

const load = (bookingId) =>
  Booking.findById(bookingId)
    .populate('user', 'name email phone')
    .populate('room', 'name roomNumber type');

// فشل الإيميل مايعطّلش أي حاجة، بنسجّله بس
const deliver = (label, message) =>
  sendEmail(message).catch((err) => console.error(`${label} email failed:`, err.message));

const safely = (label, task) =>
  task().catch((err) => console.error(`${label} notification failed:`, err.message));

const notifyBookingConfirmed = (bookingId) =>
  safely('Booking confirmation', async () => {
    const booking = await load(bookingId);
    if (!booking?.user) return;

    await deliver('Booking confirmation', {
      to: booking.user.email,
      ...bookingConfirmedEmail(booking),
    });

    if (hotel.notifyEmail) {
      await deliver('Staff notification', {
        to: hotel.notifyEmail,
        ...newBookingStaffEmail(booking),
      });
    }
  });

const notifyBookingCancelled = (bookingId, flags) =>
  safely('Booking cancellation', async () => {
    const booking = await load(bookingId);
    if (!booking?.user) return;

    await deliver('Booking cancellation', {
      to: booking.user.email,
      ...bookingCancelledEmail(booking, flags),
    });
  });

const notifyBookingExpired = (bookingId) =>
  safely('Booking expiry', async () => {
    const booking = await load(bookingId);
    if (!booking?.user) return;

    await deliver('Booking expiry', {
      to: booking.user.email,
      ...bookingExpiredEmail(booking),
    });
  });

module.exports = { notifyBookingConfirmed, notifyBookingCancelled, notifyBookingExpired };