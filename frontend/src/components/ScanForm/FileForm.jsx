import { forwardRef, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import FileField from '../fields/FileField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { fileSchema, ALLOWED_EXTENSIONS, MAX_FILE_BYTES } from '../../validation/fileSchema.js';
import { formatBytes } from '../../validation/rules.js';

const INITIAL = { file: null, sender: '', receivedAt: '' };

const FileForm = forwardRef(function FileForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(fileSchema, INITIAL);
  const { clearErrors, setFieldErrors } = form;

  useImperativeHandle(ref, () => ({ clearErrors, setFieldErrors }), [clearErrors, setFieldErrors]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    onScan({
      file: values.file,
      sender: values.sender.trim(),
      receivedAt: values.receivedAt,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <FileField
        label="File Upload"
        accept={ALLOWED_EXTENSIONS.join(',')}
        hint={`Windows executable (.exe), up to ${formatBytes(MAX_FILE_BYTES)}. The file is inspected statically and never executed.`}
        {...form.getFieldProps('file')}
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
        info="We'll inspect the executable's Windows API imports for potential malware. The file is never executed."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default FileForm;
