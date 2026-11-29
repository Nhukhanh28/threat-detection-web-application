import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { smsSchema, SMS_LIMITS } from '../../validation/smsSchema.js';
import { nowForDateInput } from '../../validation/rules.js';

const INITIAL = { message: '', sender: '', receivedAt: '' };

const SmsForm = forwardRef(function SmsForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(smsSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;

<<<<<<< Updated upstream
  // Examples and saved drafts use the same field names as the form
  const fill = useCallback((fields) => {
    clearErrors();
    Object.entries({ ...INITIAL, ...fields }).forEach(([name, value]) => setValue(name, value));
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
        placeholder="Paste the SMS content here..."
        max={SMS_LIMITS.max}
        warnAt={SMS_LIMITS.warnAt}
        warnMessage="Long message: only the first part is analysed."
        {...form.getFieldProps('message')}
      />
      <div className="row">
        <TextField
          label="Sender"
          icon="user"
          placeholder="e.g. +84 90 123 4567"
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
        info="We'll analyze the SMS content for potential threats. The sender and date are saved with the report."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default SmsForm;
