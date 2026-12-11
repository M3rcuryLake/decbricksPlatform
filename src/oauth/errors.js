export class OAuthError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'OAuthError';
    this.code = code;
  }
}
