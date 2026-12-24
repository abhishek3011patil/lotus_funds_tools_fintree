import { Router } from "express";
import { activateRA, getDisclaimerHistoryByRA, resendPasswordLink, suspendUser } from "../controllers/admin.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { requireAdmin } from "../middlewares/admin.middleware";
import whatsappRoutes from "./whatsapp.routes";
import { approvePaidRegistration } from "../controllers/adminSubscriptionApproval.controller";
import { runSubscriptionNotificationPass } from "../controllers/subscriptionNotification.controller";
import { getAdminBillingRecords } from "../controllers/adminBilling.controller";
import {
  getAllSupportRequests,
  getSupportRequestById,
  updateSupportRequest,
  getNewSupportRequestCount,
  getSupportRequestMessages,
  addSupportRequestMessage
} from "../controllers/support.controller";
import adminEmployeeRoutes from "./adminEmployee.routes";



const router = Router();

router.post("/approve-user", authenticate, requireAdmin, approvePaidRegistration);

router.post("/suspend-user", authenticate, requireAdmin, suspendUser);

router.post(
  "/subscription-notifications/run",
  authenticate,
  requireAdmin,
  runSubscriptionNotificationPass
);

router.post(
  "/resend-password-link",
  authenticate,
  requireAdmin,
  resendPasswordLink
);

router.put(
  "/activate/ra/:id",
  authenticate,
  requireAdmin,
  activateRA
);


router.get(
  "/history/:userId",
  authenticate,
  requireAdmin,
  getDisclaimerHistoryByRA
);

router.get(
  "/billing/records",
  authenticate,
  requireAdmin,
  getAdminBillingRecords
);

// ADMIN SUPPORT REQUESTS

router.get(
  "/support/requests",
  authenticate,
  requireAdmin,
  getAllSupportRequests
);

// Get new support request count for sidebar badge
router.get(
  "/support/requests/unread-count",
  authenticate,
  requireAdmin,
  getNewSupportRequestCount
);

router.get(
  "/support/requests/:id",
  authenticate,
  requireAdmin,
  getSupportRequestById
);

router.put(
  "/support/requests/:id",
  authenticate,
  requireAdmin,
  updateSupportRequest
);

router.get(
  "/support/requests/:id/messages",
  authenticate,
  requireAdmin,
  getSupportRequestMessages
);

router.post(
  "/support/requests/:id/messages",
  authenticate,
  requireAdmin,
  addSupportRequestMessage
);

// ADMIN EMPLOYEE MANAGEMENT
router.use("/employees", adminEmployeeRoutes);

export default router;
