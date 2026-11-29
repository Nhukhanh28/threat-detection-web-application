import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { emailSchema, EMAIL_LIMITS } from '../../validation/emailSchema.js';
import { nowForDateInput } from '../../validation/rules.js';
import { joinEmailContent, splitEmailContent } from '../../lib/emailContent.js';

// One "Message Content" box (Figma). On submit it is split into the subject and body
// the backend expects; a saved draft ({subject, body}) is joined back into the box.
const INITIAL = { content: '', sender: '', receivedAt: '' };

function toFormValues({ subject, body, sender = '', receivedAt = '' }) {
  return { content: joinEmailContent(subject, body), sender, receivedAt };
}

const EmailForm = forwardRef(function EmailForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(emailSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;

<<<<<<< Updated upstream
  const fill = useCallback((fields) => {
    clearErrors();
    Object.entries(toFormValues(fields)).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

  const loadExample = useCallback((example) => fill(example.fields), [fill]);
  const setDraft = useCallback((draft) => fill(draft), [fill]);
=======
  const setDraft = useCallback((draft) => {
    clearErrors();
    Object.entries(draft).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);
>>>>>>> Stashed changes

  useImperativeHandle(
    ref,
    () => ({ clearErrors, setFieldErrors, setDraft }),
    [clearErrors, setFieldErrors, setDraft],
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    const { subject, body } = splitEmailContent(values.content);
    onScan({
      subject,
      body,
      sender: values.sender.trim(),
      receivedAt: values.receivedAt,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <TextAreaField
        label="Message Content"
        placeholder="Paste the email or message content here..."
        max={EMAIL_LIMITS.contentMax}
        warnAt={EMAIL_LIMITS.contentWarnAt}
        warnMessage="Long email: only the first part is analysed."
        hint='Tip: start with "Subject: ..." on the first line to include the subject.'
        {...form.getFieldProps('content')}
      />
      <div className="row">
        <TextField
          label="Sender"
          icon="user"
          placeholder="e.g. sender@domain.com"
          {...form.getFieldProps('sender')}
        />
        <TextField
          label="Received Date"
          type="datetime-local"
          icon="calendar"
          optional
          max={nowForDateInput()}
          {...form.getFieldProps('receivedAt')}
        />
      </div>
      <FormFooter
        info="We'll analyze the message content for potential threats. The sender and date are saved with the report."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default EmailForm;
