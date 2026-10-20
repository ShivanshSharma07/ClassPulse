export function errorHandler(err, req, res, _next) {
  console.error(`[ClassPulse Error] ${req.method} ${req.url}:`, err);

  const statusCode = err.status || err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    error: message,
    path: req.originalUrl,
    timestamp: new Date().toISOString(),
  });
}
