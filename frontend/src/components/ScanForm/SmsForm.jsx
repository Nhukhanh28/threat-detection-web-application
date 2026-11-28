import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextAreaField from '../fields/TextAreaField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { smsSchema, SMS_LIMITS } from '../../validation/smsSchema.js';

const INITIAL = { message: '' };

const SmsForm = forwardRef(function SmsForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(smsSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;

  const loadExample = useCallback((example) => {
    clearErrors();
    setValue('message', example.fields.message);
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
      message: values.message.trim(),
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
      <FormFooter
        info="We'll analyze the SMS text for potential threats."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default SmsForm;
