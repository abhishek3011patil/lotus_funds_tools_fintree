import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import "../config/env";
import { pool } from "../db";
import { isSuperAdminMfaEnabled } from "../config/superAdminMfa";

export interface AuthRequest extends Request {
    user?: {
        id: string;
        role?: string;
         name?: string;
        email?: string;
    };
    allowedRAIds?: string[] | null;
}

export const authenticate = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const authHeader = req.headers.authorization;

        // 1️⃣ No header
        if (!authHeader) {
            return res.status(401).json({ message: "Authorization header missing" });
        }

        // 2️⃣ Wrong format
        if (!authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ message: "Invalid authorization format" });
        }

        // 3️⃣ Extract token safely
        const token = authHeader.split(" ")[1];

        if (!token) {
            return res.status(401).json({ message: "Token missing" });
        }

        // 4️⃣ Verify token
       const decoded = jwt.verify(
    token,
    process.env.JWT_SECRET!
) as {
    id: string;
    role: string;
    name?: string;
    email?: string;
    purpose?: string;
    mfaVerified?: boolean;
};

       if (decoded.purpose && decoded.purpose !== "session") {
           return res.status(401).json({ message: "Complete authentication before continuing" });
       }

     const normalizedRole = decoded.role?.toUpperCase();

if (normalizedRole === "EMPLOYEE" && /^\d+$/.test(String(decoded.id))) {
    // Newly managed employees have integer IDs. Existing company employees
    // retain UUIDs and must continue to authenticate through company_users.
    const employee = await pool.query(
        `SELECT id, status FROM employees WHERE id = $1`,
        [decoded.id]
    );

    const current = employee.rows[0];

    if (!current || String(current.status).toUpperCase() !== "ACTIVE") {
        return res.status(401).json({
            message: "Employee account is unavailable",
        });
    }

    decoded.role = "EMPLOYEE";

} else if (
    ["ADMIN", "SUPERADMIN", "SUPER_ADMIN", "EMPLOYEE"].includes(normalizedRole)
) {
    // Admin and Super Admin IDs are UUIDs.
    const company = await pool.query(
        `SELECT role, status FROM company_users WHERE id = $1`,
        [decoded.id]
    );

    const current = company.rows[0];

    if (!current || String(current.status).toUpperCase() !== "ACTIVE") {
        return res.status(401).json({
            message: "Account is unavailable",
        });
    }

    decoded.role = current.role;
}
       if (decoded.role === "SUPERADMIN" &&
           (decoded.purpose !== "session" || (isSuperAdminMfaEnabled() && decoded.mfaVerified !== true))) {
           return res.status(401).json({ message: "Super Admin authentication is required" });
       }

       req.user = {
    id: decoded.id,
    role: decoded.role,
    name: decoded.name,
    email: decoded.email,
};


        next();
    } catch (error: any) {
    console.warn("JWT ERROR:", error.message); // 🔥 show exact issue
    
    return res.status(401).json({ message: "Invalid token" });
}
};
