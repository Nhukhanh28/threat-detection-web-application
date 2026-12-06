import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { emailSchema, EMAIL_LIMITS } from '../../validation/emailSchema.js';
import { todayForDateInput } from '../../validation/rules.js';
import { assessLanguage, NOT_ENGLISH_WARNING } from '../../lib/languageCheck.js';

const INITIAL = { subject: '', body: '', sender: '', receivedAt: '' };

const EmailForm = forwardRef(function EmailForm({ isSubmitting, onScan, onClear }, ref) {
  const form = useFormValidation(emailSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;
  const receivedDateMax = todayForDateInput();
  // The models are English-only: warn (without blocking) when the subject and body look like another language
  const languageNotice = assessLanguage(`${form.values.subject} ${form.values.body}`) === 'not_english'
    ? NOT_ENGLISH_WARNING : null;

  const resetForm = useCallback(() => {
    clearErrors();
    Object.entries(INITIAL).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

  const loadExample = useCallback((example) => {
    clearErrors();
    Object.entries(example.fields).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

  // Parent components use these methods to load examples or reset the form imperatively.
  useImperativeHandle(
    ref,
    () => ({ clearErrors, setFieldErrors, loadExample, resetForm }),
    [clearErrors, setFieldErrors, loadExample, resetForm],
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    // Trim scanned text fields once before submission so stored and scored values stay consistent.
    onScan({
      subject: values.subject.trim(),
      body: values.body.trim(),
      sender: values.sender.trim(),
      receivedAt: values.receivedAt,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <TextField
        label="Subject"
        optional
        placeholder="e.g. Urgent: verify your account"
        maxLength={EMAIL_LIMITS.subject}
        {...form.getFieldProps('subject')}
      />
      <TextAreaField
        label="Email body"
        placeholder="Paste the email content here…"
        required
        max={EMAIL_LIMITS.bodyMax}
        warnAt={EMAIL_LIMITS.bodyWarnAt}
        warnMessage="Long email: only the first part is analysed."
        notice={languageNotice}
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
          type="date"
          max={receivedDateMax}
          optional
          {...form.getFieldProps('receivedAt')}
        />
      </div>
      <FormFooter
        info="The model scores the subject and body only. Sender and received date are shown for context, not scored."
        isSubmitting={isSubmitting}
        onClear={onClear}
      />
    </form>
  );
});

export default EmailForm;
