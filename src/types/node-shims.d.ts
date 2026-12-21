declare module 'nodemailer' {
  interface TransportOptions {
    host?: string;
    port?: number;
    secure?: boolean;
    auth?: { user: string; pass: string };
  }
  interface MailOptions {
    from: string;
    to: string;
    subject: string;
    text?: string;
    html?: string;
  }
  interface Transporter {
    sendMail(options: MailOptions): Promise<{ messageId?: string }>;
  }
  const nodemailer: {
    createTransport(options: TransportOptions): Transporter;
  };
  export default nodemailer;
}

declare module 'node:fs';
declare module 'node:path';
declare module 'node:crypto';

declare const process: {
  cwd(): string;
  pid: number;
  env: Record<string, string | undefined>;
};

declare const Buffer: {
  from(input: string, encoding?: string): {
    length: number;
    toString(encoding?: string): string;
  };
};
