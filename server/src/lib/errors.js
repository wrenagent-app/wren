export class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}
export const bad = (msg, code = 'bad_request') => new HttpError(400, code, msg);
export const notFound = (what = 'resource') => new HttpError(404, 'not_found', `${what} not found`);
