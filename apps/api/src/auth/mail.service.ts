import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../config/env.js';

/** Transactional email. Locally everything lands in Mailpit (http://localhost:8025). */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    this.transport = createTransport({
      host: config.get('SMTP_HOST', { infer: true }),
      port: config.get('SMTP_PORT', { infer: true }),
      secure: false,
    });
    this.from = config.get('MAIL_FROM', { infer: true });
  }

  onModuleDestroy() {
    this.transport.close();
  }

  sendVerificationCode(to: string, code: string) {
    return this.send(
      to,
      `${code} is your Wayside code`,
      `Welcome to Wayside.\n\nYour verification code is ${code}. It expires in 15 minutes.\n\nIf you didn't sign up, you can ignore this email.`,
    );
  }

  sendPasswordResetCode(to: string, code: string) {
    return this.send(
      to,
      `${code} is your Wayside password reset code`,
      `Use ${code} to reset your Wayside password. It expires in 15 minutes.\n\nIf you didn't ask for this, you can ignore this email. Your password won't change.`,
    );
  }

  private async send(to: string, subject: string, text: string) {
    await this.transport.sendMail({ from: this.from, to, subject, text });
    this.logger.log(`Sent "${subject.replace(/\d{6}/, '******')}" to ${to}`);
  }
}
