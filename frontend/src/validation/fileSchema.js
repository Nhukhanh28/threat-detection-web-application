import { required, fileExtension, notEmptyFile, maxFileSize } from './rules.js';

// The backend provides the exact feature names for each channel. The browser
// only checks that uploaded values are structurally valid before submission.
export const FILE_TYPES = [
  { value: 'android', label: 'Android (system-call counts)', short: 'Android' },
  { value: 'pe', label: 'Windows PE (import flags)', short: 'Windows PE' },
];

export const ALLOWED_EXTENSIONS = ['.csv', '.json'];
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const SAMPLE_BYTES = 64 * 1024; // only the start of a CSV is checked on the client
const MAX_ROWS_CHECKED = 50;

function checkCsv(text) {
  const rows = text
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((l) => l.split(',').map((c) => c.trim()));
  if (rows.length === 0) return 'The file has no data.';

  // First row is a header if any cell is non-numeric (a "-1" counts as numeric).
  const hasHeader = rows[0].some((c) => c !== '' && Number.isNaN(Number(c)));
  const width = rows[0].length;
  if (width < 1 || width > 2000) return `Expected at most 2000 feature columns, found ${width}.`;
  const data = hasHeader ? rows.slice(1) : rows;
  if (data.length === 0) return 'The file has a header but no data rows.';

  for (let i = 0; i < Math.min(data.length, MAX_ROWS_CHECKED); i++) {
    const lineNo = i + 1 + (hasHeader ? 1 : 0);
    const row = data[i];
    if (row.length !== width) return `Row ${lineNo} has ${row.length} columns (expected ${width}).`;
    const bad = row.findIndex((c) => c === '' || !Number.isFinite(Number(c)) || Number(c) < 0);
    if (bad !== -1) return `Row ${lineNo}, column ${bad + 1}: values must be non-negative numbers.`;
  }
  return null;
}

// JSON: an object {feature: value}, an array of numbers, or an array of either.
function checkJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return 'Invalid JSON.';
  }
  const isNumberList = Array.isArray(data) && data.every((x) => typeof x === 'number');
  const items = Array.isArray(data) && !isNumberList ? data : [data];
  if (items.length === 0) return 'The file has no data.';

  for (let i = 0; i < Math.min(items.length, MAX_ROWS_CHECKED); i++) {
    const item = items[i];
    if (item === null || typeof item !== 'object') {
      return `Item ${i + 1} must be an object of feature values.`;
    }
    const vals = Array.isArray(item) ? item : Object.values(item);
    if (vals.length < 1 || vals.length > 2000) return `Item ${i + 1} must contain 1 to 2000 features.`;
    if (vals.some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) {
      return `Item ${i + 1}: all values must be non-negative numbers.`;
    }
  }
  return null;
}

// Async rule: needs to read the file, and depends on the selected file type.
export async function featureFileContent(file, values) {
  if (!file) return null;
  const type = FILE_TYPES.find((t) => t.value === values.fileType);
  if (!type) return null; // the fileType rule reports this
  const name = file.name.toLowerCase();
  try {
    if (name.endsWith('.json')) return checkJson(await file.text(), type);
    if (name.endsWith('.csv')) {
      let text = await file.slice(0, SAMPLE_BYTES).text();
      if (file.size > SAMPLE_BYTES) {
        const cut = text.lastIndexOf('\n');
        if (cut > 0) text = text.slice(0, cut); // drop the partial last line
      }
      return checkCsv(text, type);
    }
  } catch {
    return 'Could not read the file.';
  }
  return null;
}

export const fileSchema = {
  fileType: [required('Choose the file type.')],
  file: [
    required('Choose a file to scan.'),
    fileExtension(ALLOWED_EXTENSIONS, `Choose a ${ALLOWED_EXTENSIONS.join(' or ')} file.`),
    notEmptyFile(),
    maxFileSize(MAX_FILE_BYTES),
    featureFileContent,
  ],
};

// Sample template so users can see the expected format.
export function buildSampleCsv(typeValue, featureNames) {
  if (!FILE_TYPES.some((type) => type.value === typeValue)) return '';
  const names = featureNames ?? (typeValue === 'android'
    ? Array.from({ length: 455 }, (_, i) => `feature_${i + 1}`)
    : Array.from({ length: 1000 }, (_, i) => `feature_${i + 1}`));
  const header = names.join(',');
  const row = Array.from({ length: names.length }, () => 0).join(',');
  return `${header}\n${row}\n`;
}
