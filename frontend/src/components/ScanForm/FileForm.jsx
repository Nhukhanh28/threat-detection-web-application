import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import FileField from '../fields/FileField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { fileSchema, ALLOWED_EXTENSIONS, MAX_FILE_BYTES } from '../../validation/fileSchema.js';
import { formatBytes, nowForDateInput } from '../../validation/rules.js';

const INITIAL = { file: null, sender: '', receivedAt: '' };

const FileForm = forwardRef(function FileForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(fileSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;
  const maxFileSize = formatBytes(MAX_FILE_BYTES);

  const loadExample = useCallback((example) => {
    clearErrors();
    setValue('file', new File([example.fileContent], example.fileName, { type: 'application/json' }));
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
        supportText={`Supports: EXE, CSV, JSON (max ${maxFileSize})`}
        {...form.getFieldProps('file')}
      />
      <div className="row">
        <TextField
          label="Sender"
          icon="user"
          optional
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
        info="We'll analyze the file content for potential threats. The sender and date are saved with the report."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default FileForm;
