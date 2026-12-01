import { forwardRef, useCallback, useImperativeHandle } from 'react';
import TextField from '../fields/TextField.jsx';
import FileField from '../fields/FileField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import { fileSchema, ALLOWED_EXTENSIONS, MAX_FILE_BYTES } from '../../validation/fileSchema.js';
import { formatBytes, todayForDateInput } from '../../validation/rules.js';

const INITIAL = { file: null, sender: '', receivedAt: '' };

const FileForm = forwardRef(function FileForm({ isSubmitting, onScan, onClear }, ref) {
  const form = useFormValidation(fileSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue } = form;
  const maxFileSize = formatBytes(MAX_FILE_BYTES);
  const receivedDateMax = todayForDateInput();

  const resetForm = useCallback(() => {
    clearErrors();
    Object.entries(INITIAL).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

  const loadExample = useCallback((example) => {
    clearErrors();
    setValue('file', new File([example.fileContent], example.fileName, { type: 'application/json' }));
    Object.entries(example.fields).forEach(([name, value]) => setValue(name, value));
  }, [clearErrors, setValue]);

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
    onScan({
      file: values.file,
      sender: values.sender.trim(),
      receivedAt: values.receivedAt,
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <FileField
        label="Malware file or feature data"
        accept={ALLOWED_EXTENSIONS.join(',')}
        // Shown inside the drop area: what each upload type means for the models
        supportText="Windows .exe (scored by the PE model) or CSV/JSON feature data for PE or Android (matched by feature names)."
        hint={`Maximum file size: ${maxFileSize}. CSV needs a header and one data row; JSON uses {"features": {...}}. Raw APK, PDF, DOC, XLS, and ZIP files are not supported.`}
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
          type="date"
          max={receivedDateMax}
          optional
          {...form.getFieldProps('receivedAt')}
        />
      </div>
      <FormFooter
        info="The backend routes EXE files to the PE model and matches CSV/JSON feature names to the Android or PE model. It rejects ambiguous feature sets rather than guessing. Sender and date are context only, not scored."
        isSubmitting={isSubmitting}
        onClear={onClear}
      />
    </form>
  );
});

export default FileForm;
