import { forwardRef, useImperativeHandle } from 'react';
import SelectField from '../fields/SelectField.jsx';
import FileField from '../fields/FileField.jsx';
import FormFooter from './FormFooter.jsx';
import useFormValidation from '../../hooks/useFormValidation.js';
import {
  fileSchema,
  FILE_TYPES,
  ALLOWED_EXTENSIONS,
  MAX_FILE_BYTES,
  buildSampleCsv,
} from '../../validation/fileSchema.js';
import { formatBytes } from '../../validation/rules.js';

const INITIAL = { fileType: '', file: null };

async function downloadSample(typeValue) {
  const base = import.meta.env.VITE_API_URL ?? '/api';
  const response = await fetch(`${base}/features/${typeValue}`);
  const data = await response.json();
  if (!response.ok || !Array.isArray(data?.features)) return;
  const blob = new Blob([buildSampleCsv(typeValue, data.features)], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sample_${typeValue}_features.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const FileForm = forwardRef(function FileForm({ isSubmitting, onScan }, ref) {
  const form = useFormValidation(fileSchema, INITIAL);
  const { clearErrors, setFieldErrors, setValue, revalidate } = form;

  useImperativeHandle(ref, () => ({ clearErrors, setFieldErrors }), [clearErrors, setFieldErrors]);

  const typeProps = form.getFieldProps('fileType');
  const handleTypeChange = (e) => {
    setValue('fileType', e.target.value);
    revalidate('file'); // the same file can be valid for one type and invalid for the other
  };

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const { valid, values } = await form.validateAll();
    if (!valid) return;
    onScan({ fileType: values.fileType, file: values.file });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="scan-form__form">
      <SelectField
        label="File type"
        options={FILE_TYPES.map(({ value, label }) => ({ value, label }))}
        {...typeProps}
        onChange={handleTypeChange}
      />
      <FileField
        label="Feature file"
        accept={ALLOWED_EXTENSIONS.join(',')}
        hint={`${ALLOWED_EXTENSIONS.join(' or ')}, up to ${formatBytes(MAX_FILE_BYTES)}. Contains extracted features, not the program itself.`}
        {...form.getFieldProps('file')}
      >
        {form.values.fileType && (
          <button type="button" className="link-btn" onClick={() => downloadSample(form.values.fileType)}>
            Download sample template
          </button>
        )}
      </FileField>
      <FormFooter
        info="We'll check the feature file's format, then analyze it for potential malware. The file is never executed."
        isSubmitting={isSubmitting}
      />
    </form>
  );
});

export default FileForm;
