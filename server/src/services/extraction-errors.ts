interface ExtractionErrorResponse {
  status: number;
  body: {
    error: string;
    code: string;
  };
}

export class ExtractionInputError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status = 422,
  ) {
    super(message);
    this.name = 'ExtractionInputError';
  }
}

export function mapExtractionError(error: unknown): ExtractionErrorResponse {
  if (error instanceof ExtractionInputError) {
    return {
      status: error.status,
      body: { error: error.message, code: error.code },
    };
  }

  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  if (lower.includes('too large to scan') || lower.includes('too long to scan')) {
    return {
      status: 422,
      body: {
        error: message,
        code: 'PDF_SCAN_LIMIT',
      },
    };
  }

  if (lower.includes('password') || lower.includes('encrypted')) {
    return {
      status: 422,
      body: {
        error: 'This PDF is password-protected. Save an unlocked copy and upload it again.',
        code: 'PDF_PASSWORD_REQUIRED',
      },
    };
  }

  return {
    status: 500,
    body: {
      error: 'The file was read, but its punch items could not be extracted. Please try again.',
      code: 'EXTRACTION_FAILED',
    },
  };
}
