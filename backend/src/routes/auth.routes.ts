import express from "express";
import rateLimit from "express-rate-limit";
import { isSessionCheck } from "../middlewares/rateLimit.middleware";

import {
  login,
  logout,
  getMe,
  sendOtp,
  verifyOtp,
  changeAdminPassword,
  sendLoginOtp,
  requestPasswordReset,
} from "../controllers/auth.controller";

import {
  completePasswordSetup,
  validatePasswordSetupToken,
} from "../controllers/passwordSetup.controller";

import {
  authenticate,
} from "../middlewares/auth.middleware";

import {
  requireAdmin,
} from "../middlewares/admin.middleware";
import { getAuthenticatorSetup, confirmAuthenticatorSetup } from "../controllers/superAdminMfa.controller";

const router = express.Router();

console.log("✅ AUTH ROUTES LOADED");

// Keep authentication protected with a budget independent of dashboard/API
// traffic. Existing password setup and reset limits still apply below.
router.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  // Session reads are covered by the API limiter, independently of login/OTP.
  skip: (req) => (req.method === "GET" || req.method === "HEAD") && isSessionCheck(req.path),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication requests. Please try again in 15 minutes.",
  },
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many failed login attempts. Please try again in 15 minutes.",
  },
});

const passwordSetupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Too many password setup requests. Please try again later.",
  },
});

const passwordResetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Too many password reset requests. Please try again later.",
  },
});

/* Public password-setup flow */

router.get(
  "/password-setup/validate",
  passwordSetupLimiter,
  validatePasswordSetupToken
);

router.post(
  "/password-setup",
  passwordSetupLimiter,
  completePasswordSetup
);

router.post(
  "/request-password-reset",
  passwordResetRequestLimiter,
  requestPasswordReset
);

/* Authentication */

router.post(
  "/login",
  loginLimiter,
  (req, res, next) => {
    console.log("🔥 LOGIN ROUTE HIT");
    next();
  },
  login
);
router.get("/super-admin/mfa/setup", getAuthenticatorSetup);
router.post("/super-admin/mfa/confirm", loginLimiter, confirmAuthenticatorSetup);

router.post(
  "/logout",
  authenticate,
  logout
);

router.post(
    "/send-otp",
    sendLoginOtp
);

router.get(
  "/me",
  authenticate,
  getMe
);

/* Legacy OTP password flow */

router.post(
  "/request-otp",
  passwordSetupLimiter,
  sendOtp
);

router.post(
  "/verify-otp-and-set-password",
  passwordSetupLimiter,
  verifyOtp
);

/* Admin password */

router.post(
  "/admin/change-password",
  authenticate,
  requireAdmin,
  changeAdminPassword
);

/* Temporary test routes */

router.get(
  "/test-auth",
  (_req, res) => {
    res.send("AUTH ROUTES WORKING");
  }
);

router.get(
  "/test-change",
  (_req, res) => {
    res.send(
      "CHANGE PASSWORD ROUTE WORKING"
    );
  }
);

export default router;
