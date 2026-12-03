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
        label="Upload your file"
        accept={ALLOWED_EXTENSIONS.join(',')}
        supportText="A Windows .exe, or a CSV or JSON feature file."
        hint={`Up to ${maxFileSize}. A CSV needs a header row and one data row; a JSON file uses {"features": {...}}.`}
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
        info={(
          // UX review: tell users which files are accepted, in as few words as possible
          <span className="upload-types">
            <strong>You can upload:</strong> a Windows program (.exe), or an Android or Windows PE
            feature file (.csv or .json).
            <span className="upload-types__no">Not supported: APK, PDF, Word, Excel or ZIP files.</span>
          </span>
        )}
        isSubmitting={isSubmitting}
        onClear={onClear}
      />
    </form>
  );
});

export default FileForm;
