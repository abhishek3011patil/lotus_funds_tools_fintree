import type { NextFunction, Response } from "express";
import type { AuthRequest } from "./auth.middleware";

// authenticate refreshes the company account role and status from the database.
export const requireSuperAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
  if (String(req.user?.role || "").toUpperCase() !== "SUPERADMIN") {
    return res.status(403).json({ message: "Super Admin access required" });
  }
  next();
};
