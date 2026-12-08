import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  register,
  verifyEmail,
  resendOtp,
  login,
  forgotPassword,
  resetPassword,
  logout,
  getMe,
  demoLogin,
  updateProfile,
  inviteFaculty,
  acceptFacultyInvite,
  adminUpdateUserStatus,
  verifySmtpHealth,
  sendSmtpTestEmail,
} from '../controllers/authController.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = Router();

function createAuthLimiter(maxRequests, message) {
  const override = parseInt(process.env.AUTH_RATE_LIMIT_MAX || '0', 10);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: override > 0 ? override : maxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'RATE_LIMITED',
      error: message,
    },
  });
}

const registerLimiter = createAuthLimiter(
  25,
  'Too many registration requests from this IP. Please wait 15 minutes and try again.'
);
const otpVerifyLimiter = createAuthLimiter(
  30,
  'Too many OTP verification attempts from this IP. Please wait 15 minutes and try again.'
);
const otpSendLimiter = createAuthLimiter(
  15,
  'Too many OTP email requests from this IP. Please wait before requesting another code.'
);
const loginLimiter = createAuthLimiter(
  40,
  'Too many login attempts from this IP. Please wait 15 minutes and try again.'
);
const resetLimiter = createAuthLimiter(
  20,
  'Too many password reset requests from this IP. Please wait 15 minutes and try again.'
);

// Public authentication & email OTP verification endpoints
router.post('/register', registerLimiter, register);
router.post('/verify-email', otpVerifyLimiter, verifyEmail);
router.post('/resend-otp', otpSendLimiter, resendOtp);
router.post('/login', loginLimiter, login);
router.post('/forgot-password', otpSendLimiter, forgotPassword);
router.post('/reset-password', resetLimiter, resetPassword);
router.post('/demo-login', loginLimiter, demoLogin);

// Authorized faculty invitation, account lifecycle & safe SMTP diagnostics
router.post('/faculty/invite', authenticateToken, requireRole('teacher'), inviteFaculty);
router.post('/faculty/accept-invite', resetLimiter, acceptFacultyInvite);
router.patch('/admin/users/:id/status', authenticateToken, requireRole('teacher'), adminUpdateUserStatus);
router.post('/smtp/verify', authenticateToken, requireRole('teacher'), otpSendLimiter, verifySmtpHealth);
router.post('/smtp/test-email', authenticateToken, requireRole('teacher'), otpSendLimiter, sendSmtpTestEmail);

// Authenticated session & profile endpoints
router.post('/logout', authenticateToken, logout);
router.get('/me', authenticateToken, getMe);
router.put('/profile', authenticateToken, updateProfile);

export default router;
