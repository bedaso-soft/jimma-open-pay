/**
 * An error the server reports on purpose. `message` is the error code, for
 * example "invalid_credentials". Some errors say how long to wait.
 */
export class ServiceError extends Error {
  readonly retryAfterSeconds?: number;

  constructor(code: string, retryAfterSeconds?: number) {
    super(code);
    this.name = 'ServiceError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
