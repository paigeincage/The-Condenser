const ACCEPT_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
  'text/csv',
  'text/html',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

interface FileSelectionResult {
  accepted: File[];
  error: string | null;
}

function isAcceptedType(file: File): boolean {
  return ACCEPT_TYPES.has(file.type)
    || /\.(pdf|docx|xlsx|xlsm|csv|txt|html?|zip|jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

/**
 * Accept any number of files of any size — large files stream automatically in
 * chunks on upload so there is no artificial size or batch ceiling.
 */
export function selectSourceFiles(
  _existing: readonly File[],
  incoming: readonly File[],
): FileSelectionResult {
  const accepted: File[] = [];
  const unsupported: string[] = [];

  for (const file of incoming) {
    if (!isAcceptedType(file)) {
      unsupported.push(file.name);
      continue;
    }
    accepted.push(file);
  }

  const error = unsupported.length > 0
    ? `${unsupported[0]} is not a supported file type.`
    : null;

  return { accepted, error };
}
