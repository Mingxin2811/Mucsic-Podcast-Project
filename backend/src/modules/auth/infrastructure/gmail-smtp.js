import nodemailer from 'nodemailer';

export function createVerificationSender(
  { gmailSmtpUser, gmailSmtpAppPassword },
  createMailTransport = nodemailer.createTransport,
) {
  if (!gmailSmtpUser || !gmailSmtpAppPassword) return undefined;

  const transport = createMailTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: gmailSmtpUser, pass: gmailSmtpAppPassword },
  });

  return async (email, otp) => {
    try {
      const result = await transport.sendMail({
        from: { name: 'Soundwave', address: gmailSmtpUser },
        to: { address: email },
        subject: 'Mã xác minh email Soundwave',
        text: `Mã xác minh email của bạn là ${otp}. Mã có hiệu lực trong 5 phút.`,
        signal: AbortSignal.timeout(5000),
      });
      return result.accepted.length === 1 ? 'accepted' : 'unknown';
    } catch (error) {
      // A timeout or a dropped connection can hide the server's final reply.
      const rejected = error?.responseCode >= 400 && error.responseCode < 600;
      return rejected ? 'failed' : 'unknown';
    }
  };
}
