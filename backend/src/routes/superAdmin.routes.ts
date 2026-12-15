import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireSuperAdmin } from "../middlewares/superAdmin.middleware";
import { getCompanyAccounts, updateCompanyAccount, getPlatformSummary } from "../controllers/superAdmin.controller";
import { getAuditLogs, exportAuditLogs } from "../controllers/audit.controller";

const router = Router();
router.use(authenticate, requireSuperAdmin);
router.get("/summary", getPlatformSummary);
router.get("/accounts", getCompanyAccounts);
router.patch("/accounts/:id", updateCompanyAccount);
router.get("/audit-logs", getAuditLogs);
router.get("/audit-logs/export", exportAuditLogs);
export default router;
