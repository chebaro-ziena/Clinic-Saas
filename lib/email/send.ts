import "server-only";
import type { ReactElement } from "react";
import { Resend } from "resend";

type Attachment = { filename: string; content: string; contentType: string };

type EmailMessage = {
  to: string;
  subject: string;
  react: ReactElement;
  attachments?: Attachment[];
  /** Resend dedupes sends with the same key for 24 hours. */
  idempotencyKey?: string;
};

export class EmailSendError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmailSendError";
  }
}

const apiKey = () => process.env.AUTH_RESEND_KEY;
const sender = () =>
  process.env.EMAIL_FROM ?? "ClinicSaas <onboarding@resend.dev>";

/**
 * Sends a transactional email through Resend. Without `AUTH_RESEND_KEY`
 * (local dev, tests) the message is logged instead of sent.
 */
export const sendEmail = async ({
  to,
  subject,
  react,
  attachments = [],
  idempotencyKey,
}: EmailMessage): Promise<void> => {
  const key = apiKey();
  if (!key) {
    console.info(
      `[email] (not sent, no AUTH_RESEND_KEY) to=${to} "${subject}"`,
    );
    return;
  }
  const { error } = await new Resend(key).emails.send(
    {
      from: sender(),
      to,
      subject,
      react,
      attachments: attachments.map((file) => ({
        filename: file.filename,
        content: Buffer.from(file.content).toString("base64"),
        contentType: file.contentType,
      })),
    },
    idempotencyKey ? { idempotencyKey } : undefined,
  );
  if (error) throw new EmailSendError(error.message);
};
