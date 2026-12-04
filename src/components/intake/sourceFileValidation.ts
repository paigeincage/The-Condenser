const ACCEPT_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
  'text/csv',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_SOURCE_FILE_BYTES = 64 * 1024 * 1024;
export const MAX_SOURCE_FILES = 20;

interface FileSelectionResult {
  accepted: File[];
  error: string | null;
}

function isAcceptedType(file: File): boolean {
  return ACCEPT_TYPES.has(file.type)
    || /\.(pdf|docx|xlsx|xlsm|csv|txt|zip|jpe?g|png|webp)$/i.test(file.name);
}

export function selectSourceFiles(
  existing: readonly File[],
  incoming: readonly File[],
): FileSelectionResult {
  const accepted: File[] = [];
  const oversized: string[] = [];
  const unsupported: string[] = [];
  let tooMany = false;

  for (const file of incoming) {
    if (!isAcceptedType(file)) {
      unsupported.push(file.name);
      continue;
    }
    if (file.size > MAX_SOURCE_FILE_BYTES) {
      oversized.push(file.name);
      continue;
    }
    if (existing.length + accepted.length >= MAX_SOURCE_FILES) {
      tooMany = true;
      continue;
    }
    accepted.push(file);
  }

  const messages: string[] = [];
  if (oversized.length > 0) {
    messages.push(`${oversized[0]} is larger than 64 MB. Choose a smaller file.`);
  }
  if (unsupported.length > 0) {
    messages.push(`${unsupported[0]} is not a supported file type.`);
  }
  if (tooMany) {
    messages.push(`You can upload up to ${MAX_SOURCE_FILES} files at a time.`);
  }

  return { accepted, error: messages.length > 0 ? messages.join(' ') : null };
}
