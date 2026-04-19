import nodemailer, { Transporter } from "nodemailer";
class MailerService {
  public static async createTransporter(): Promise<Transporter> {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT),
      secure: Boolean(process.env.SMTP_SECURE),
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
}
export default MailerService;
