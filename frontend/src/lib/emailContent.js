// The Email tab has one "Message Content" box (Figma), but the backend and the email
// model expect a subject and a body. A first line starting with "Subject:" becomes the
// subject; everything else is the body. These helpers convert in both directions.

const SUBJECT_LINE = /^\s*subject\s*:\s*(.*)$/i;

// "Subject: Hi\n\nBody text" -> { subject: 'Hi', body: 'Body text' }
export function splitEmailContent(content) {
  const text = String(content ?? '').trim();
  const [firstLine, ...rest] = text.split(/\r?\n/);
  const match = SUBJECT_LINE.exec(firstLine ?? '');
  if (!match) return { subject: '', body: text };
  return { subject: match[1].trim(), body: rest.join('\n').trim() };
}

// { subject: 'Hi', body: 'Body text' } -> "Subject: Hi\n\nBody text" (used to refill the form)
export function joinEmailContent(subject, body) {
  const s = String(subject ?? '').trim();
  const b = String(body ?? '').trim();
  return s ? `Subject: ${s}\n\n${b}`.trim() : b;
}
