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

  if (lower.includes('credit balance is too low') || lower.includes('purchase credits')) {
    return {
      status: 503,
      body: {
        error: 'AI extraction is unavailable because the Anthropic API account is out of credits. Add credits or update the API key, then try again.',
        code: 'AI_CREDITS_REQUIRED',
      },
    };
  }

  if (lower.includes('api key') || lower.includes('authentication')) {
    return {
      status: 503,
      body: {
        error: 'AI extraction is not configured correctly. Check the Anthropic API key, then try again.',
        code: 'AI_CONFIGURATION_ERROR',
      },
    };
  }

  if (lower.includes('rate limit') || lower.includes('overloaded')) {
    return {
      status: 503,
      body: {
        error: 'AI extraction is temporarily busy. Wait a moment and try again.',
        code: 'AI_TEMPORARILY_UNAVAILABLE',
      },
    };
  }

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
