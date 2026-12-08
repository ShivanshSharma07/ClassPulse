import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';

import authRoutes from './backend/src/routes/auth.js';
import courseRoutes from './backend/src/routes/courses.js';
import syllabusRoutes from './backend/src/routes/syllabus.js';
import sessionRoutes from './backend/src/routes/sessions.js';
import attendanceRoutes from './backend/src/routes/attendance.js';
import pollRoutes from './backend/src/routes/polls.js';
import doubtRoutes from './backend/src/routes/doubts.js';
import quizRoutes from './backend/src/routes/quizzes.js';
import analyticsRoutes from './backend/src/routes/analytics.js';
import healthRoutes from './backend/src/routes/health.js';
import { errorHandler } from './backend/src/middleware/errorHandler.js';
import { initializeDatabase } from './backend/config/database.js';
import { initSocketServer } from './backend/src/realtime/socket.js';
import { logSmtpStartupValidation } from './backend/src/services/emailService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers via Helmet (iframe-safe for preview & inline SVG/styles)
app.use(
  helmet({
    frameguard: false,
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Explicit CORS origin validator shared between Express and Socket.IO
const allowedOrigins = new Set(
  [
    process.env.FRONTEND_URL,
    process.env.APP_URL,
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
  ].filter(Boolean)
);

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(run\.app|vercel\.app)$/i.test(origin)) return true;
  return false;
}

app.use(
  cors({
    origin(origin, callback) {
      callback(null, isOriginAllowed(origin));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// General API rate limiter (auth endpoints also enforce stricter dedicated limiters in routes/auth.js)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many requests. Please slow down and try again shortly.',
  },
});

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Request Logger
app.use((req, _res, next) => {
  if (req.url.startsWith('/api')) {
    console.log(`[API ${req.method}] ${req.url}`);
  }
  next();
});

// Apply general API rate limiter
app.use('/api', apiLimiter);

// REST API Endpoints
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/syllabus', syllabusRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/polls', pollRoutes);
app.use('/api/doubts', doubtRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/analytics', analyticsRoutes);

// Explicit JSON 404 for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Error Handling Middleware for API
app.use('/api', errorHandler);

// Static frontend serving with explicit SVG MIME support
const frontendDir = path.join(__dirname, 'frontend');
app.use(
  express.static(frontendDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.svg')) {
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      }
    },
  })
);

// Clean URL routing for HTML pages
app.get('/', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

app.get('/index.html', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

app.get('/login', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'login.html'));
});

app.get('/register', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'register.html'));
});

app.get('/student-dashboard', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'student-dashboard.html'));
});

app.get('/teacher-dashboard', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'teacher-dashboard.html'));
});

app.get('/attendance', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'attendance.html'));
});

app.get('/polls', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'polls.html'));
});

app.get('/doubts', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'doubts.html'));
});

app.get('/quizzes', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'quizzes.html'));
});

app.get('/profile', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'profile.html'));
});

// Fallback to index.html for unmatched non-API routes
app.get('*', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// Create HTTP server and attach Socket.IO real-time hub
const httpServer = http.createServer(app);
initSocketServer(httpServer, isOriginAllowed);

async function startServer() {
  await initializeDatabase();

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[ClassPulse Server] HTTP + Socket.IO listening on http://0.0.0.0:${PORT}`);
  });

  // Validate SMTP configuration & live connectivity at startup without exposing credentials
  logSmtpStartupValidation().catch((err) => {
    console.error('[ClassPulse Email] Startup validation error:', err.message);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('[ClassPulse Fatal Startup Error]:', err);
  });
} else {
  initializeDatabase().catch((err) => {
    console.error('[ClassPulse Vercel DB Init Error]:', err);
  });
}

export default app;
