const crypto = require('crypto');
const ApiError = require('../utils/ApiError');
const { kashier, backendUrl } = require('../config/env');

const API_BASE =
  kashier.mode === 'live' ? 'https://api.kashier.io' : 'https://test-api.kashier.io';

// الترتيب ده ثابت حسب توثيق Kashier، وأي حقل ناقص بيتكتب "null"
const REDIRECT_FIELDS = [
  'paymentStatus',
  'cardDataToken',
  'maskedCard',
  'merchantOrderId',
  'orderId',
  'cardBrand',
  'orderReference',
  'transactionId',
  'amount',
  'currency',
];

const assertConfigured = () => {
  if (!kashier.merchantId || !kashier.apiKey || !kashier.secretKey) {
    throw new ApiError(503, 'Online payment is not configured');
  }
};

const sign = (payload) =>
  crypto.createHmac('sha256', kashier.apiKey).update(payload).digest('hex');

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || '').toLowerCase());
  const y = Buffer.from(String(b || '').toLowerCase());
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// بيعمل Payment Session عند Kashier ويرجّع الرابط اللي النزيل هيدفع منه
const createSession = async ({
  orderId,
  amount,
  currency,
  email,
  customerReference,
  description,
  expireAt,
}) => {
  assertConfigured();

  const body = {
    expireAt: expireAt.toISOString(),
    maxFailureAttempts: 3,
    paymentType: 'credit',
    amount: amount.toFixed(2),
    currency,
    order: orderId,
    merchantId: kashier.merchantId,
    merchantRedirect: `${backendUrl}/api/v1/payments/kashier/return`,
    display: 'ar',
    type: 'one-time',
    allowedMethods: 'card',
    failureRedirect: false,
    description,
    customer: { email, reference: customerReference },
  };

  // الـ Webhook محتاج عنوان عام على الإنترنت، ومش هيشتغل على localhost
  if (!/localhost|127\.0\.0\.1/.test(backendUrl)) {
    body.serverWebhook = `${backendUrl}/api/v1/payments/kashier/webhook`;
  }

  const response = await fetch(`${API_BASE}/v3/payment/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: kashier.secretKey,
      'api-key': kashier.apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  const json = await response.json().catch(() => null);

  if (!response.ok || !json?.sessionUrl) {
    console.error('Kashier session error:', response.status, JSON.stringify(json));
    throw new ApiError(502, 'Could not start the payment. Please try again');
  }

  return { sessionId: json._id, sessionUrl: json.sessionUrl };
};

// التحقق من توقيع الرجوع (Redirect) بعد الدفع
const verifyRedirectSignature = (query) => {
  assertConfigured();
  const body = REDIRECT_FIELDS.map((field) => `${field}=${query[field] ?? 'null'}`).join('&');
  return safeEqual(sign(body), query.signature);
};

// ترميز RFC3986 للقيم بس (مش للنص كله)
const encodeValue = (value) =>
  encodeURIComponent(String(value ?? '')).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );

// التحقق من توقيع الـ Webhook
const verifyWebhookSignature = (data, receivedSignature) => {
  assertConfigured();
  if (!data || !Array.isArray(data.signatureKeys)) return false;

  const payload = [...data.signatureKeys]
    .sort()
    .map((key) => `${key}=${encodeValue(data[key])}`)
    .join('&');

  return safeEqual(sign(payload), receivedSignature);
};

module.exports = { createSession, verifyRedirectSignature, verifyWebhookSignature };