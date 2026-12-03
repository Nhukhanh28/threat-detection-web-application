// Content checks for uploaded files, run in the browser before anything is sent.
//
// The backend (backend/app/routers/malware.py) applies the same structural rules and stays the
// authority: these checks only let the user fix an obvious mistake straight away, under the file
// field, instead of waiting for the server to reject the upload in the scanning popup.
// Rules mirrored here:
//   .exe  - must start with the Windows program header "MZ" (pe_extractor.py)
//   .csv  - UTF-8, a header row of unique, non-empty feature names, and exactly ONE row of values
//           with the same number of values as the header (_read_csv / _parse_feature_csv)
//   .json - valid UTF-8 JSON shaped {"features": {"name": number, ...}} with values >= 0
//           (_parse_feature_json and FeatureInput in schemas.py)
// Feature NAMES are not checked here: only the server knows which features each model uses.

const MAX_FEATURES = 2000; // FeatureInput allows at most 2,000 features per scan

// Splits CSV text into rows of cells. Handles quoted cells ("a,b"), doubled quotes ("")
// and Windows (CRLF) line endings, which is all a one-row feature file needs.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const isBlankRow = (row) => row.every((value) => value.trim() === '');

// Returns an error message for a one-row feature CSV, or null when its layout is valid.
export function checkCsvText(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, '')); // ignore a UTF-8 byte-order mark
  const header = rows.shift()?.map((name) => name.trim());
  if (!header || isBlankRow(header)) {
    return 'This CSV is empty. It needs a header row of feature names and one row of values.';
  }
  if (header.some((name) => !name)) {
    return 'Every column in the header row needs a feature name (one column has none).';
  }
  const duplicate = header.find((name, i) => header.indexOf(name) !== i);
  if (duplicate) return `The feature name "${duplicate}" appears twice in the header row.`;

  const dataRows = rows.filter((row) => !isBlankRow(row));
  if (dataRows.length === 0) {
    return 'This CSV has a header row but no values. Add one row of feature values under the header.';
  }
  if (dataRows.length > 1) {
    return `This CSV has ${dataRows.length} rows of values, but one upload scans one app or program. `
      + 'Keep the header row and exactly one row of values.';
  }
  if (dataRows[0].length !== header.length) {
    return `The row of values has ${dataRows[0].length} values but the header has ${header.length} names. `
      + 'Give every feature name exactly one value.';
  }
  return null;
}

// Returns an error message for a feature JSON file, or null when its layout is valid.
export function checkJsonText(text) {
  let payload;
  try {
    payload = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return 'This JSON file cannot be read. Check for a missing comma, quote or bracket.';
  }
  const features = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload.features : undefined;
  if (!features || typeof features !== 'object' || Array.isArray(features)) {
    return 'A JSON feature file must look like {"features": {"feature_name": 1, ...}}.';
  }
  const entries = Object.entries(features);
  if (entries.length === 0) return 'The "features" object is empty. Add at least one feature and its value.';
  if (entries.length > MAX_FEATURES) return `This file has ${entries.length} features; the limit is ${MAX_FEATURES}.`;
  const bad = entries.find(([, value]) => typeof value !== 'number' || !Number.isFinite(value) || value < 0);
  if (bad) return `The value of "${bad[0]}" must be a number of 0 or more.`;
  return null;
}

// Reads a file as UTF-8 text; returns null when the bytes are not valid UTF-8.
async function readUtf8(file) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return null;
  }
}

// Async validation rule for the File tab (see fileSchema.js). Returns a message or null.
export async function checkFeatureFileContent(file) {
  if (!file || file.size === 0) return null; // "required" and "not empty" rules report these
  const extension = file.name.split('.').pop().toLowerCase();

  if (extension === 'exe') {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    return head[0] === 0x4d && head[1] === 0x5a // "MZ": the start of every Windows program
      ? null
      : 'This .exe is not a Windows program file. Choose a real Windows program, or a CSV/JSON feature file.';
  }
  if (extension !== 'csv' && extension !== 'json') return null; // the type rule reports others

  const text = await readUtf8(file);
  if (text === null) return `This ${extension.toUpperCase()} file is not saved as UTF-8 text. Save it as UTF-8 and upload it again.`;
  return extension === 'csv' ? checkCsvText(text) : checkJsonText(text);
}
