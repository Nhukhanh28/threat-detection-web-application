import { required, fileExtension, notEmptyFile, maxFileSize } from './rules.js';

// ASSUMPTION: the column counts below are the number of feature columns each
// model expects. Change them if your model's input differs (e.g. a label column).
export const FILE_TYPES = [
  { value: 'android', label: 'Android (system-call counts)', short: 'Android', columns: 455 },
  { value: 'pe', label: 'Windows PE (import flags)', short: 'Windows PE', columns: 1000 },
];

export const ALLOWED_EXTENSIONS = ['.csv', '.json'];
export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const SAMPLE_BYTES = 64 * 1024; // only the start of a CSV is checked on the client
const MAX_ROWS_CHECKED = 50;

function checkCsv(text, type) {
  const rows = text
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((l) => l.split(',').map((c) => c.trim()));
  if (rows.length === 0) return 'The file has no data.';

  // First row is a header if any cell is non-numeric (a "-1" counts as numeric).
  const hasHeader = rows[0].some((c) => c !== '' && Number.isNaN(Number(c)));
  const width = rows[0].length;
  if (width !== type.columns) {
    return `Expected ${type.columns} feature columns for ${type.short}, found ${width}.`;
  }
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
function checkJson(text, type) {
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
    if (vals.length !== type.columns) {
      return `Item ${i + 1} has ${vals.length} features (expected ${type.columns} for ${type.short}).`;
    }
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
export function buildSampleCsv(typeValue) {
  const type = FILE_TYPES.find((t) => t.value === typeValue);
  if (!type) return '';
  const header = Array.from({ length: type.columns }, (_, i) => `feature_${i + 1}`).join(',');
  const row = Array.from({ length: type.columns }, () => 0).join(',');
  return `${header}\n${row}\n`;
}
