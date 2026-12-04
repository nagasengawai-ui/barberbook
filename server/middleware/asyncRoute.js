export const asyncRoute = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}
