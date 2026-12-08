import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { dataService } from '../services/dataService.js';

// Use configured JWT_SECRET in production/local .env, or a strong ephemeral key in memory when unset.
const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim().length < 16) {
  console.warn('[ClassPulse Auth] JWT_SECRET not set in environment; using ephemeral runtime signing key.');
}

// Server-side revoked token store (keyed by raw token -> expiry epoch ms)
const revokedTokens = new Map();

function pruneRevokedTokens() {
  const now = Date.now();
  for (const [tok, expMs] of revokedTokens.entries()) {
    if (expMs <= now) {
      revokedTokens.delete(tok);
    }
  }
}

export function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      tokenVersion: Number(user.token_version || user.tokenVersion || 1),
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  pruneRevokedTokens();
  if (revokedTokens.has(token)) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export function revokeToken(token) {
  if (!token || typeof token !== 'string') return;
  pruneRevokedTokens();
  try {
    const decoded = jwt.decode(token);
    const expMs = decoded && decoded.exp ? decoded.exp * 1000 : Date.now() + 24 * 60 * 60 * 1000;
    revokedTokens.set(token, expMs);
  } catch {
    revokedTokens.set(token, Date.now() + 24 * 60 * 60 * 1000);
  }
}

export async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    res.status(401).json({
      success: false,
      error: 'Authentication required. Missing Bearer token in Authorization header.',
    });
    return;
  }

  const decoded = verifyToken(token);
  if (!decoded || !decoded.id) {
    res.status(401).json({
      success: false,
      error: 'Invalid or expired authentication token. Please sign in again.',
    });
    return;
  }

  try {
    const liveUser = await dataService.findUserById(decoded.id);
    if (!liveUser) {
      res.status(401).json({
        success: false,
        error: 'Account not found or no longer active. Please sign in again.',
      });
      return;
    }

    if (liveUser.account_status === 'disabled') {
      res.status(403).json({
        success: false,
        code: 'ACCOUNT_DISABLED',
        error: 'Your account has been disabled by the academic administration.',
      });
      return;
    }

    if (!liveUser.email_verified || liveUser.account_status !== 'active') {
      res.status(403).json({
        success: false,
        code: 'EMAIL_NOT_VERIFIED',
        error: 'Email verification is required before accessing ClassPulse.',
      });
      return;
    }

    const tokenVer = Number(decoded.tokenVersion || 1);
    const liveVer = Number(liveUser.token_version || 1);
    if (tokenVer !== liveVer) {
      res.status(401).json({
        success: false,
        code: 'SESSION_REVOKED',
        error: 'Your session has been revoked after a security update. Please sign in again.',
      });
      return;
    }

    req.user = {
      id: liveUser.id,
      name: liveUser.name,
      email: liveUser.email,
      role: liveUser.role,
      tokenVersion: liveVer,
    };
    req.token = token;
    next();
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err.message || 'Unable to verify active session.',
    });
  }
}

export function requireRole(allowedRole) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Unauthorized. Authentication token missing.' });
      return;
    }

    if (req.user.role !== allowedRole) {
      res.status(403).json({
        success: false,
        error: `Forbidden. This action requires '${allowedRole}' privileges.`,
      });
      return;
    }

    next();
  };
}
