import { forwardRef, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { emailSchema, EMAIL_LIMITS } from '../../validation/emailSchema.js';
import { nowForDateInput } from '../../validation/rules.js';

const INITIAL = { subject: '', body: '', sender: '', receivedDate: '' };

const EmailForm = forwardRef(function EmailForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(emailSchema, INITIAL);
  const { clearErrors, setFieldErrors } = form;

  useImperativeHandle(ref, () => ({ clearErrors, setFieldErrors }), [clearErrors, setFieldErrors]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    onScan({
      subject: values.subject.trim(),
      body: values.body.trim(),
      sender: values.sender.trim(),
      receivedAt: values.receivedDate ? new Date(values.receivedDate).toISOString() : null,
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
        <TextField label="Sender" optional placeholder="e.g. security@bank.com" {...form.getFieldProps('sender')} />
        <TextField
          label="Received date"
          optional
          type="datetime-local"
          max={nowForDateInput()}
          {...form.getFieldProps('receivedDate')}
        />
      </div>
      <FormFooter
        info="We'll analyze the email content, sender and metadata for potential threats."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default EmailForm;
