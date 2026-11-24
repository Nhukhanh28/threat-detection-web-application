import { required, notEmptyFile, maxFileSize, maxLength, notFuture } from './rules.js';

export const ALLOWED_EXTENSIONS = ['.exe', '.csv', '.json'];
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const fileSchema = {
  file: [
    required('Choose a file to scan.'),
    (file) => {
      if (!file) return null;
      const extension = `.${file.name.split('.').pop().toLowerCase()}`;
      return ALLOWED_EXTENSIONS.includes(extension)
        ? null
        : 'Choose a Windows executable (.exe) or a CSV/JSON feature file.';
    },
    notEmptyFile(),
    maxFileSize(MAX_FILE_BYTES),
  ],
  sender: [maxLength(254)],
  receivedAt: [notFuture()],
};
