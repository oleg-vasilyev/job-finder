// One email, cut down to what the classifier and the alert reader need. The
// caps are applied where the message is parsed, so nothing downstream has to
// wonder how big this can get.
export interface MailItem {
  messageId: string;
  from: string;
  subject: string;
  text: string;
  html?: string;
}
