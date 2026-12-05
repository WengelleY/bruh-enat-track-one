// Nothing from this API may be cached by the browser or a proxy.
export function noStore(req, res, next) {
  res.set('Cache-Control', 'no-store, max-age=0');
  res.set('Pragma', 'no-cache');
  next();
}

// Never echo internal errors or request data back, and never log bodies.
export function errorHandler(err, req, res, _next) {
  console.error(`[error] ${req.method} ${req.path}: ${err.message}`);
  if (res.headersSent) return;
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'server_error' });
}

export function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  err.expose = true;
  return err;
}
