import { required, notEmptyFile, maxFileSize, maxLength, notFuture } from './rules.js';
import { checkFeatureFileContent } from './fileContent.js';

// File tab validation. The backend repeats every check (backend/app/routers/malware.py).
export const ALLOWED_EXTENSIONS = ['.exe', '.csv', '.json'];
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

// File types people often try, with the reason they cannot be scanned
const UNSUPPORTED_HINTS = {
  apk: 'Android .apk files cannot be scanned directly. Extract the app\'s features into a CSV or JSON file first.',
  zip: 'ZIP files cannot be scanned. Unzip it and upload the .exe, .csv or .json file inside.',
};

// Says which type was chosen and what to upload instead
export function unsupportedTypeMessage(fileName) {
  const extension = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
  if (UNSUPPORTED_HINTS[extension]) return UNSUPPORTED_HINTS[extension];
  const chosen = extension ? `.${extension} files` : 'Files without an extension';
  return `${chosen} cannot be scanned. Upload a Windows program (.exe), or a CSV or JSON feature file.`;
}

export const fileSchema = {
  file: [
    required('Choose a file to scan.'),
    (file) => {
      if (!file) return null;
      const extension = `.${file.name.split('.').pop().toLowerCase()}`;
      return ALLOWED_EXTENSIONS.includes(extension) ? null : unsupportedTypeMessage(file.name);
    },
    notEmptyFile('This file is empty (0 bytes). Choose the file again.'),
    maxFileSize(MAX_FILE_BYTES, 'This file is larger than 25 MB, the upload limit.'),
    checkFeatureFileContent, // reads the file: header and one row of values, JSON layout, .exe header
  ],
  sender: [maxLength(254)],
  receivedAt: [notFuture()],
};
