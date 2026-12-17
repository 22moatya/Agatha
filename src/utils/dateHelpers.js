const ApiError = require('./ApiError');

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_NIGHTS = 30;

// بيحوّل "2026-12-01" لتاريخ (منتصف الليل UTC) ويتأكد إنه تاريخ حقيقي
const parseDate = (value, field) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, `${field} must be in YYYY-MM-DD format`);
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new ApiError(400, `${field} is not a valid date`);
  }

  return date;
};

// تاريخ النهارده (منتصف الليل UTC)
const today = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

const nightsBetween = (checkIn, checkOut) =>
  Math.round((checkOut - checkIn) / DAY_MS);

// بيتحقق من تواريخ الإقامة ويرجع عدد الليالي
const parseStayDates = (checkInRaw, checkOutRaw) => {
  const checkIn = parseDate(checkInRaw, 'checkIn');
  const checkOut = parseDate(checkOutRaw, 'checkOut');

  if (checkIn < today()) {
    throw new ApiError(400, 'Check-in date cannot be in the past');
  }
  if (checkOut <= checkIn) {
    throw new ApiError(400, 'Check-out must be after check-in');
  }

  const nights = nightsBetween(checkIn, checkOut);
  if (nights > MAX_NIGHTS) {
    throw new ApiError(400, `Maximum stay is ${MAX_NIGHTS} nights`);
  }

  return { checkIn, checkOut, nights };
};

// بيحوّل from/to (الاتنين شاملين) لمدى [from, end). الافتراضي آخر 30 يوم
const parseRange = (fromRaw, toRaw, maxDays = 366) => {
  const to = toRaw ? parseDate(toRaw, 'to') : today();
  const from = fromRaw
    ? parseDate(fromRaw, 'from')
    : new Date(to.getTime() - 29 * DAY_MS);

  if (from > to) throw new ApiError(400, 'from must be on or before to');

  const end = new Date(to.getTime() + DAY_MS);
  const days = nightsBetween(from, end);

  if (days > maxDays) throw new ApiError(400, `Date range cannot exceed ${maxDays} days`);

  return { from, end, days };
};


module.exports = { DAY_MS, parseDate, today, nightsBetween, parseStayDates, parseRange };