import type { CarrierErrorCode } from '../types/domain';

export class CarrierServiceError extends Error {
  public readonly code: CarrierErrorCode;
  public readonly httpStatus?: number;
  public readonly raw?: unknown;

  constructor(
    code: CarrierErrorCode,
    message: string,
    options?: { httpStatus?: number; raw?: unknown; cause?: Error }
  ) {
    super(message, { cause: options?.cause });
    this.name = 'CarrierServiceError';
    this.code = code;
    this.httpStatus = options?.httpStatus;
    this.raw = options?.raw;
  }

  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      httpStatus: this.httpStatus,
      raw: this.raw,
    };
  }
}

export class AuthError extends CarrierServiceError {
  constructor(message: string, options?: { httpStatus?: number; raw?: unknown }) {
    super('AUTH_FAILED', message, options);
    this.name = 'AuthError';
  }
}

export class ValidationError extends CarrierServiceError {
  constructor(message: string, raw?: unknown) {
    super('INVALID_REQUEST', message, { raw });
    this.name = 'ValidationError';
  }
}

export class NetworkError extends CarrierServiceError {
  constructor(message: string, cause?: Error) {
    super('NETWORK_ERROR', message, { cause });
    this.name = 'NetworkError';
  }
}

export class TimeoutError extends CarrierServiceError {
  constructor(message: string) {
    super('TIMEOUT', message);
    this.name = 'TimeoutError';
  }
}

export class ParseError extends CarrierServiceError {
  constructor(message: string, raw?: unknown) {
    super('PARSE_ERROR', message, { raw });
    this.name = 'ParseError';
  }
}

export class RateLimitError extends CarrierServiceError {
  constructor(message: string, raw?: unknown) {
    super('RATE_LIMITED', message, { raw, httpStatus: 429 });
    this.name = 'RateLimitError';
  }
}
