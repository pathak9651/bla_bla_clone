const nodemailer = require("nodemailer");
const {
  smtpFrom,
  smtpHost,
  smtpPassword,
  smtpPort,
  smtpSecure,
  smtpUser,
} = require("../config/env");

let transporter;

function isSmtpConfigured() {
  return Boolean(smtpHost && smtpUser && smtpPassword && smtpFrom);
}

function getTransporter() {
  if (!isSmtpConfigured()) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM."
    );
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: { user: smtpUser, pass: smtpPassword },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });
  }
  return transporter;
}

async function sendPasswordResetOtp(email, otp) {
  await getTransporter().sendMail({
    from: smtpFrom,
    to: email,
    subject: "RideGo password reset code",
    text: `Your RideGo password reset code is ${otp}. It expires in 10 minutes.`,
    html: `<p>Your RideGo password reset code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:5px">${otp}</p><p>This code expires in 10 minutes. If you did not request this, ignore this email.</p>`,
  });
}

module.exports = { isSmtpConfigured, sendPasswordResetOtp };
