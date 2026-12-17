const { hotel } = require('../config/env');

// أي نص جاي من مستخدم لازم يتهرّب قبل ما يدخل في HTML
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);

const formatDate = (date) =>
  new Date(date).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const formatMoney = (amount) =>
  `${Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} EGP`;

const layout = (title, bodyHtml) => `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,sans-serif;color:#1b1f23;">
    <div style="max-width:520px;margin:auto;background:#ffffff;border-radius:8px;padding:32px;">
      <h2 style="margin-top:0;color:#12283b;">${escapeHtml(title)}</h2>
      ${bodyHtml}
      <hr style="border:none;border-top:1px solid #e6eaee;margin:24px 0;">
      <p style="color:#5f6f7d;font-size:13px;margin:0;">
        ${escapeHtml(hotel.name)}${hotel.phone ? ` · ${escapeHtml(hotel.phone)}` : ''}
      </p>
    </div>
  </body>
</html>`;

const button = (url, label) => `
  <p style="margin:24px 0;">
    <a href="${escapeHtml(url)}"
       style="background:#c0362c;color:#ffffff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;">
      ${escapeHtml(label)}
    </a>
  </p>`;

const hasValue = ([, value]) => value !== undefined && value !== null && value !== '';

// جدول تفاصيل (HTML) ونفس التفاصيل كنص عادي
const detailsTable = (rows) => `
  <table style="width:100%;border-collapse:collapse;margin:16px 0;">
    ${rows
      .filter(hasValue)
      .map(
        ([label, value]) => `
      <tr>
        <td style="padding:8px 0;color:#5f6f7d;border-bottom:1px solid #e6eaee;">${escapeHtml(label)}</td>
        <td style="padding:8px 0;text-align:right;border-bottom:1px solid #e6eaee;"><strong>${escapeHtml(value)}</strong></td>
      </tr>`
      )
      .join('')}
  </table>`;

const detailsText = (rows) =>
  rows
    .filter(hasValue)
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');

const guestName = (booking) => booking.user?.name || 'Guest';
const roomLabel = (booking) =>
  booking.room ? `${booking.room.name} (No. ${booking.room.roomNumber})` : 'Room';

const bookingRows = (booking) => [
  ['Booking ID', booking._id.toString()],
  ['Room', roomLabel(booking)],
  ['Check-in', formatDate(booking.checkIn)],
  ['Check-out', formatDate(booking.checkOut)],
  ['Nights', booking.nights],
  ['Guests', booking.guests],
  ['Total price', formatMoney(booking.totalPrice)],
];

const POLICY_NOTE = 'The deposit is non-refundable if the booking is cancelled.';

const resetPasswordEmail = ({ name, url, minutes }) => ({
  subject: 'Reset your password',
  text:
    `Hi ${name},\n\n` +
    `We received a request to reset your password. Open this link to choose a new one ` +
    `(valid for ${minutes} minutes):\n${url}\n\n` +
    `If you did not request this, you can ignore this email.`,
  html: layout(
    'Reset your password',
    `<p>Hi ${escapeHtml(name)},</p>
     <p>We received a request to reset your password. The link below is valid for ${minutes} minutes.</p>
     ${button(url, 'Choose a new password')}
     <p style="color:#5f6f7d;font-size:13px;">If you did not request this, you can safely ignore this email.</p>`
  ),
});

const bookingConfirmedEmail = (booking) => {
  const rows = [
    ...bookingRows(booking),
    ['Deposit paid', formatMoney(booking.depositAmount)],
    ['Balance due at the hotel', formatMoney(booking.remainingAmount)],
    ['Special requests', booking.specialRequests],
  ];

  return {
    subject: `Booking confirmed: ${booking.room?.name ?? 'your stay'}`,
    text:
      `Hi ${guestName(booking)},\n\n` +
      `Your booking is confirmed. We received your deposit and your room is reserved.\n\n` +
      `${detailsText(rows)}\n\n` +
      `The remaining balance is paid at the hotel.\n${POLICY_NOTE}`,
    html: layout(
      'Your booking is confirmed',
      `<p>Hi ${escapeHtml(guestName(booking))},</p>
       <p>Thank you! We received your deposit and your room is reserved.</p>
       ${detailsTable(rows)}
       <p>The remaining balance is paid at the hotel.</p>
       <p style="color:#5f6f7d;font-size:13px;">${escapeHtml(POLICY_NOTE)}</p>`
    ),
  };
};

const bookingCancelledEmail = (booking, { depositPaid, refundPending }) => {
  let paymentNote = 'No payment was taken for this booking.';

  if (depositPaid && refundPending) {
    paymentNote = `Your deposit of ${formatMoney(booking.depositAmount)} will be refunded. We will contact you about the refund.`;
  } else if (depositPaid) {
    paymentNote = `As per our cancellation policy, the deposit of ${formatMoney(booking.depositAmount)} is non-refundable.`;
  }

  const rows = bookingRows(booking);

  return {
    subject: 'Your booking has been cancelled',
    text:
      `Hi ${guestName(booking)},\n\n` +
      `Your booking has been cancelled.\n\n${detailsText(rows)}\n\n${paymentNote}`,
    html: layout(
      'Your booking has been cancelled',
      `<p>Hi ${escapeHtml(guestName(booking))},</p>
       <p>Your booking has been cancelled.</p>
       ${detailsTable(rows)}
       <p>${escapeHtml(paymentNote)}</p>`
    ),
  };
};

const bookingExpiredEmail = (booking) => {
  const rows = bookingRows(booking);

  return {
    subject: 'Your booking was not completed',
    text:
      `Hi ${guestName(booking)},\n\n` +
      `We did not receive the deposit in time, so the booking below was cancelled and the room was released.\n\n` +
      `${detailsText(rows)}\n\nNo payment was taken. You are welcome to book again at any time.`,
    html: layout(
      'Your booking was not completed',
      `<p>Hi ${escapeHtml(guestName(booking))},</p>
       <p>We did not receive the deposit in time, so this booking was cancelled and the room was released.</p>
       ${detailsTable(rows)}
       <p>No payment was taken. You are welcome to book again at any time.</p>`
    ),
  };
};

// إشعار للفندق بحجز جديد اتأكد
const newBookingStaffEmail = (booking) => {
  const rows = [
    ['Guest', booking.user?.name],
    ['Email', booking.user?.email],
    ['Phone', booking.user?.phone],
    ...bookingRows(booking),
    ['Deposit paid', formatMoney(booking.depositAmount)],
    ['Balance due at the hotel', formatMoney(booking.remainingAmount)],
    ['Special requests', booking.specialRequests],
  ];

  return {
    subject: `New booking: ${roomLabel(booking)} · ${formatDate(booking.checkIn)}`,
    text: `A new booking was confirmed.\n\n${detailsText(rows)}`,
    html: layout('New booking confirmed', detailsTable(rows)),
  };
};

module.exports = {
  escapeHtml,
  layout,
  button,
  resetPasswordEmail,
  bookingConfirmedEmail,
  bookingCancelledEmail,
  bookingExpiredEmail,
  newBookingStaffEmail,
};