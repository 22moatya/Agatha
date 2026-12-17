const nodemailer = require('nodemailer');
const { email: emailConfig, nodeEnv } = require('../config/env');

let transporter;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: emailConfig.host,
      port: emailConfig.port,
      secure: emailConfig.port === 465,
      auth: { user: emailConfig.user, pass: emailConfig.pass },
    });
  }
  return transporter;
};

const sendEmail = async ({ to, subject, text, html }) => {
  const configured = emailConfig.host && emailConfig.user && emailConfig.pass;

  // في التطوير من غير إعدادات SMTP كاملة: نطبع الإيميل بدل ما نبعته
  if (!configured) {
    if (nodeEnv === 'production') throw new Error('Email is not configured');

    console.log(`\n📧 [DEV EMAIL] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return;
  }

  await getTransporter().sendMail({
    from: emailConfig.from,
    to,
    subject,
    text,
    html,
  });
};

module.exports = sendEmail;