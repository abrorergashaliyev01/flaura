/** Expected, user-facing failure. Messages are i18n keys. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly field?: string,
  ) {
    super(code);
    this.name = "AppError";
  }
}
