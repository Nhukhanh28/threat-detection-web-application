// File tab of the New Scan form: one Windows .exe or one CSV/JSON feature file, plus optional
// sender and received date. Inputs are checked in the browser first (validation/fileSchema.js),
// then sent as multipart form data to POST /api/predict/malware/file, which checks them again.
import { forwardRef, useCallback, useImperativeHandle, useRef } from 'react';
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
  // The last file the server rejected, with its message. Scanning the same file again would
  // only fail again, so the message is shown under the field and nothing is sent.
  const rejectedRef = useRef(null);
  const currentFile = form.values.file;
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

  // Server errors (HTTP 400/413/422) arrive here from the scanning popup via ScanForm
  const showServerErrors = useCallback((fields) => {
    if (fields.file) rejectedRef.current = { file: currentFile, message: fields.file };
    setFieldErrors(fields);
  }, [currentFile, setFieldErrors]);

  useImperativeHandle(
    ref,
    () => ({ clearErrors, setFieldErrors: showServerErrors, loadExample, resetForm }),
    [clearErrors, showServerErrors, loadExample, resetForm],
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    if (rejectedRef.current && rejectedRef.current.file === values.file) {
      setFieldErrors({ file: rejectedRef.current.message });
      return;
    }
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
        hint={`Up to ${maxFileSize}. A CSV needs a header row and exactly one row of values; a JSON file uses {"features": {...}}.`}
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
