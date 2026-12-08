/**
 * ClassPulse — Real-Time Socket.IO Engine
 * Provides JWT-authenticated, enrollment-authorized room broadcasts for live polls,
 * quizzes, attendance, doubts, sessions, and syllabus updates.
 */

import { Server } from 'socket.io';
import { verifyToken } from '../middleware/auth.js';
import { dataService } from '../services/dataService.js';

let ioInstance = null;

export function initSocketServer(httpServer, corsOriginValidator) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        const allowed = typeof corsOriginValidator === 'function' ? Boolean(corsOriginValidator(origin)) : true;
        callback(null, allowed);
      },
      methods: ['GET', 'POST'],
      credentials: false,
    },
    transports: ['websocket', 'polling'],
  });

  // Authenticate every Socket.IO connection via JWT and live tokenVersion / account status
  ioInstance.use(async (socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      (typeof socket.handshake.headers?.authorization === 'string' &&
      socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : null);

    if (!token) {
      next(new Error('Authentication required for real-time updates.'));
      return;
    }

    const decoded = verifyToken(token);
    if (!decoded || !decoded.id) {
      next(new Error('Invalid or expired authentication token.'));
      return;
    }

    try {
      const liveUser = await dataService.findUserById(decoded.id);
      if (
        !liveUser ||
        !liveUser.email_verified ||
        liveUser.account_status !== 'active' ||
        Number(decoded.tokenVersion || 1) !== Number(liveUser.token_version || 1)
      ) {
        next(new Error('Session is no longer active. Please sign in again.'));
        return;
      }

      socket.user = {
        id: liveUser.id,
        name: liveUser.name,
        email: liveUser.email,
        role: liveUser.role,
        tokenVersion: Number(liveUser.token_version || 1),
      };
      next();
    } catch {
      next(new Error('Unable to validate real-time session.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { id, role } = socket.user;
    socket.join(`user:${id}`);
    socket.join(`role:${role}`);

    // Authorize session room joins against database enrollment / faculty role
    socket.on('session:join', async (sessionId, ackCallback) => {
      const reply = (payload) => {
        if (typeof ackCallback === 'function') {
          try {
            ackCallback(payload);
          } catch {
            // Ignore client callback errors
          }
        }
      };

      const sid = parseInt(sessionId, 10);
      if (!Number.isInteger(sid) || sid <= 0) {
        const errPayload = { ok: false, sessionId: sessionId ?? null, error: 'Invalid session ID.' };
        socket.emit('session:error', errPayload);
        reply(errPayload);
        return;
      }

      try {
        const access = await dataService.canUserAccessSession(socket.user, sid);
        if (!access.allowed) {
          const errPayload = {
            ok: false,
            sessionId: sid,
            status: access.status || 403,
            error: access.reason || 'Forbidden: You are not authorized to join this session room.',
          };
          socket.emit('session:error', errPayload);
          reply(errPayload);
          return;
        }

        await socket.join(`session:${sid}`);
        reply({ ok: true, sessionId: sid, room: `session:${sid}` });
      } catch (err) {
        const errPayload = {
          ok: false,
          sessionId: sid,
          error: err.message || 'Unable to verify session access.',
        };
        socket.emit('session:error', errPayload);
        reply(errPayload);
      }
    });

    socket.on('session:leave', (sessionId, ackCallback) => {
      const sid = parseInt(sessionId, 10);
      if (Number.isInteger(sid) && sid > 0) {
        socket.leave(`session:${sid}`);
      }
      if (typeof ackCallback === 'function') {
        try {
          ackCallback({ ok: true, sessionId: sid });
        } catch {
          // Ignore
        }
      }
    });

    socket.on('disconnect', () => {
      // Socket.IO automatically removes the disconnected socket from all rooms
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToSession(sessionId, event, payload) {
  if (!ioInstance) return;
  const sid = parseInt(sessionId, 10);
  if (Number.isInteger(sid) && sid > 0) {
    ioInstance.to(`session:${sid}`).emit(event, payload);
  }
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance) return;
  const uid = parseInt(userId, 10);
  if (Number.isInteger(uid) && uid > 0) {
    ioInstance.to(`user:${uid}`).emit(event, payload);
  }
}

export function emitToAll(event, payload) {
  if (!ioInstance) return;
  ioInstance.emit(event, payload);
}

export function emitToRole(role, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`role:${role}`).emit(event, payload);
}
