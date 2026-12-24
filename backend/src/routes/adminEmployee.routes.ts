
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { requireAdmin } from "../middlewares/admin.middleware";

import {
  getAllEmployees,
  addEmployee,
  updateEmployeeCredentials,
  updateEmployeeStatus,
} from "../controllers/adminEmployee.controller";

const router = Router();

router.get("/", authenticate, requireAdmin, getAllEmployees);

router.post("/", authenticate, requireAdmin, addEmployee);

router.put(
  "/:id/credentials",
  authenticate,
  requireAdmin,
  updateEmployeeCredentials
);

router.patch(
  "/:id/status",
  authenticate,
  requireAdmin,
  updateEmployeeStatus
);

export default router;
