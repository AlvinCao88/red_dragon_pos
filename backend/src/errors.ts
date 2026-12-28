/** An expected failure. The app translates `code` into English or Chinese. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export const invalid = () => new ApiError(400, 'invalid_request');
