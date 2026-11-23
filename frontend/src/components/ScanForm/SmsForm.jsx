import { forwardRef, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { smsSchema, SMS_LIMITS } from '../../validation/smsSchema.js';
import { nowForDateInput } from '../../validation/rules.js';

const INITIAL = { message: '', sender: '', receivedDate: '' };

const SmsForm = forwardRef(function SmsForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(smsSchema, INITIAL);
  const { clearErrors, setFieldErrors } = form;

  useImperativeHandle(ref, () => ({ clearErrors, setFieldErrors }), [clearErrors, setFieldErrors]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    onScan({
      message: values.message.trim(),
      sender: values.sender.trim(),
      receivedAt: values.receivedDate ? new Date(values.receivedDate).toISOString() : null,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <TextAreaField
        label="SMS Message"
        placeholder="Paste the SMS content here…"
        max={SMS_LIMITS.max}
        warnAt={SMS_LIMITS.warnAt}
        warnMessage="Long message: only the first part is analysed."
        {...form.getFieldProps('message')}
      />
      <div className="row">
        <TextField label="Sender" optional placeholder="e.g. +84 90 123 4567" {...form.getFieldProps('sender')} />
        <TextField
          label="Received date"
          optional
          type="datetime-local"
          max={nowForDateInput()}
          {...form.getFieldProps('receivedDate')}
        />
      </div>
      <FormFooter
        info="We'll analyze the message text, sender and metadata for potential threats."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default SmsForm;
