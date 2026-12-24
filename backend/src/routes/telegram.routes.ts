import express, { Response } from "express";
import {
  getAllUsers,
  saveTelegramUser,
  updateParticipant,
  deleteParticipant,
  sendMessageToRAClients,
  sendOtp,
  verifyOtp,
  getTelegramStatus,
  getMyParticipants,
  saveParticipantRA,
  uploadExcelParticipants,
  downloadTelegramTemplate,
   updateParticipantStatus,
   addRAClientToTelegram,
  removeRAClientFromTelegram
} from "../controllers/telegram.controller";
import {
  authenticate,
  AuthRequest,
} from "../middlewares/auth.middleware";
import { getParticipantsByRA } from "../controllers/telegram.controller";
import { upload } from "../middlewares/upload";
import { pool } from "../db";
import { requireAdmin } from "../middlewares/admin.middleware";
import {
  deleteResearchCallTelegramMessages,
  getResearchCallTelegramMessageStatus,
} from "../controllers/telegramMessageHistory.controller";

const router = express.Router();

router.get('/participants', authenticate, requireAdmin, getAllUsers);
router.post("/save-user", authenticate, saveTelegramUser);
router.put("/participant/:id", authenticate, updateParticipant);
router.delete("/participant/:id", authenticate, deleteParticipant);
router.post("/send-ra-message", authenticate, sendMessageToRAClients);
router.get("/research-call/:researchCallId/messages", authenticate, getResearchCallTelegramMessageStatus);
router.delete("/research-call/:researchCallId/messages", authenticate, deleteResearchCallTelegramMessages);
router.post("/send-otp", authenticate, sendOtp);
router.post("/verify-otp", authenticate, verifyOtp);
router.get("/ra/:raId", authenticate, getParticipantsByRA);
//router.get("/telegram/status", authenticate, getTelegramStatus);

router.post(
  "/ra-client/add",
  authenticate,
  addRAClientToTelegram
);

router.delete(
  "/ra-client/:clientUserId",
  authenticate,
  removeRAClientFromTelegram
);

router.get(
  "/my-participants",
  authenticate,
  getMyParticipants
);

router.post(
  "/add-participant",
  authenticate,
  saveParticipantRA
);

router.post(
  "/upload-excel",
  authenticate,
  upload.single("file"),
  uploadExcelParticipants
);

router.patch(
  "/participant/:id/status",
  authenticate,
  updateParticipantStatus
);

router.get(
  "/download-template",
  authenticate,
  downloadTelegramTemplate
);

// ✅ STATUS ROUTE
// STATUS ROUTE
router.get(
  "/status",
  authenticate,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      // Employees do not use the users table for Telegram sessions.
      if (req.user?.role?.toUpperCase() === "EMPLOYEE") {
        res.json({
          connected: false,
        });
        return;
      }

      const userId = req.user?.id;

      const result = await pool.query(
        `
        SELECT telegram_session
        FROM users
        WHERE id = $1
        `,
        [userId]
      );

      const user = result.rows[0];

      res.json({
        connected: !!user?.telegram_session,
      });
    } catch (err) {
      console.error("Telegram Status Error:", err);

      res.status(500).json({
        connected: false,
      });
    }
  }
);
export default router;
