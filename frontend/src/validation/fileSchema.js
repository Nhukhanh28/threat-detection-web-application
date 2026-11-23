import { required, fileExtension, notEmptyFile, maxFileSize, maxLength, notFuture } from './rules.js';

export const ALLOWED_EXTENSIONS = ['.exe'];
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const fileSchema = {
  file: [
    required('Choose an executable to scan.'),
    fileExtension(ALLOWED_EXTENSIONS, 'Choose a Windows executable (.exe).'),
    notEmptyFile(),
    maxFileSize(MAX_FILE_BYTES),
  ],
  sender: [maxLength(254)],
  receivedAt: [notFuture()],
};
