import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { smsSchema, SMS_LIMITS } from '../../validation/smsSchema.js';
import { todayForDateInput } from '../../validation/rules.js';
import { assessLanguage, NOT_ENGLISH_WARNING } from '../../lib/languageCheck.js';

const INITIAL = { message: '', sender: '', receivedAt: '' };

const SmsForm = forwardRef(function SmsForm({ isSubmitting, onScan, onClear }, ref) {
  const form = useFormValidation(smsSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;
  const receivedDateMax = todayForDateInput();
  // The models are English-only: warn (without blocking) when the message looks like another language
  const languageNotice = assessLanguage(form.values.message) === 'not_english' ? NOT_ENGLISH_WARNING : null;

  const resetForm = useCallback(() => {
    clearErrors();
    Object.entries(INITIAL).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

  const loadExample = useCallback((example) => {
    clearErrors();
    setValue('message', example.fields.message);
    setValue('sender', example.fields.sender ?? '');
    setValue('receivedAt', example.fields.receivedAt ?? '');
  }, [clearErrors, setValue]);

  // Keep example loading and reset behavior available to parent components through the form ref.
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
    // Only the submitted message and sender context are passed to the scan flow.
    onScan({
      message: values.message.trim(),
      sender: values.sender.trim(),
      receivedAt: values.receivedAt,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <TextAreaField
        label="SMS Message"
        placeholder="Paste the SMS content here…"
        required
        max={SMS_LIMITS.max}
        warnAt={SMS_LIMITS.warnAt}
        warnMessage="Long message: only the first part is analysed."
        notice={languageNotice}
        {...form.getFieldProps('message')}
      />
      <div className="row">
        <TextField
          label="Sender"
          optional
          placeholder="Name or phone number"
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
        info="The model scores the message text only. Sender and received date are shown for context, not scored."
        isSubmitting={isSubmitting}
        onClear={onClear}
      />
    </form>
  );
});

export default SmsForm;
