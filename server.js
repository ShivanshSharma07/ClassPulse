import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import authRoutes from './backend/src/routes/auth.js';
import sessionRoutes from './backend/src/routes/sessions.js';
import attendanceRoutes from './backend/src/routes/attendance.js';
import pollRoutes from './backend/src/routes/polls.js';
import doubtRoutes from './backend/src/routes/doubts.js';
import quizRoutes from './backend/src/routes/quizzes.js';
import analyticsRoutes from './backend/src/routes/analytics.js';
import healthRoutes from './backend/src/routes/health.js';
import { errorHandler } from './backend/src/middleware/errorHandler.js';
import { initializeDatabase } from './backend/src/config/db.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request Logger
app.use((req, _res, next) => {
  if (req.url.startsWith('/api')) {
    console.log(`[API ${req.method}] ${req.url}`);
  }
  next();
});

// REST API Endpoints
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/polls', pollRoutes);
app.use('/api/doubts', doubtRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/analytics', analyticsRoutes);

// Error Handling Middleware for API
app.use('/api', errorHandler);

// Static frontend serving with explicit SVG MIME support
const frontendDir = path.join(__dirname, 'frontend');
app.use(express.static(frontendDir, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.svg')) {
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    }
  }
}));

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

app.get('/profile', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'profile.html'));
});

// Fallback to index.html for unmatched non-API routes
app.get('*', (req, res) => {
  if (!req.url.startsWith('/api')) {
    res.sendFile(path.join(frontendDir, 'index.html'));
  }
});

// Start Server
async function startServer() {
  await initializeDatabase();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ClassPulse Server] Listening on http://0.0.0.0:${PORT}`);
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
