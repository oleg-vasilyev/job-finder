export interface MailItem {
  messageId: string;
  from: string;
  subject: string;
  text: string;
  html?: string;
}
