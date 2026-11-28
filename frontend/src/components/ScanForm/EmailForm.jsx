import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { emailSchema, EMAIL_LIMITS } from '../../validation/emailSchema.js';

const INITIAL = { subject: '', body: '', sender: '', receivedAt: '' };

const EmailForm = forwardRef(function EmailForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(emailSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;

  const loadExample = useCallback((example) => {
    clearErrors();
    Object.entries(example.fields).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

  const setDraft = useCallback((draft) => {
    clearErrors();
    Object.entries(draft).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

  useImperativeHandle(
    ref,
    () => ({ clearErrors, setFieldErrors, loadExample, setDraft }),
    [clearErrors, setFieldErrors, loadExample, setDraft],
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    onScan({
      subject: values.subject.trim(),
      body: values.body.trim(),
      sender: values.sender.trim(),
      receivedAt: values.receivedAt,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <TextField label="Subject" optional placeholder="e.g. Urgent: verify your account" {...form.getFieldProps('subject')} />
      <TextAreaField
        label="Email body"
        placeholder="Paste the email content here…"
        max={EMAIL_LIMITS.bodyMax}
        warnAt={EMAIL_LIMITS.bodyWarnAt}
        warnMessage="Long email: only the first part is analysed."
        {...form.getFieldProps('body')}
      />
      <div className="row">
        <TextField
          label="Sender"
          optional
          placeholder="e.g. sender@domain.com"
          {...form.getFieldProps('sender')}
        />
        <TextField
          label="Received Date"
          type="datetime-local"
          optional
          {...form.getFieldProps('receivedAt')}
        />
      </div>
      <FormFooter
        info="We'll analyze the email subject and body for potential threats."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default EmailForm;
