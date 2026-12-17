// بيشيل أي مفتاح بيبدأ بـ $ أو فيه نقطة من الـ body
// عشان محدش يبعت { "email": { "$ne": null } } ويخدع استعلامات MongoDB
const clean = (value) => {
  if (Array.isArray(value)) {
    value.forEach(clean);
    return;
  }

  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete value[key];
      } else {
        clean(value[key]);
      }
    }
  }
};

const sanitize = (req, res, next) => {
  // الـ Webhook جاي من Kashier وموقّع، فمانلمسوش
  if (req.body && !req.originalUrl.startsWith('/api/v1/payments/kashier/webhook')) {
    clean(req.body);
  }
  next();
};

module.exports = sanitize;