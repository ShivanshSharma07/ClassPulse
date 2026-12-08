export function errorHandler(err, req, res, _next) {
  console.error(`[ClassPulse Error] ${req.method} ${req.url}:`, err.message || err);

  const statusCode = err.status || err.statusCode || 500;
  const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';

  // Never leak raw SQL/internal stack traces on 500 responses in production
  const safeMessage =
    statusCode >= 500 && isProd && statusCode !== 503
      ? 'An internal server error occurred. Please try again later.'
      : err.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    error: safeMessage,
    path: req.originalUrl,
    timestamp: new Date().toISOString(),
  });
}
