
import { Request, Response } from "express";
import { pool } from "../db";
import bcrypt from "bcrypt";

// GET ALL EMPLOYEES
export const getAllEmployees = async (
  req: Request,
  res: Response
) => {
  try {
    const result = await pool.query(
      `SELECT
        id,
        employee_id AS "employeeId",
        name,
        designation,
        email,
        phone,
        username,
        status,
        joined_date AS "joinedDate",
        created_at AS "createdAt"
       FROM employees
       ORDER BY created_at DESC`
    );

    return res.status(200).json({
      success: true,
      employees: result.rows
    });
  } catch (error) {
    console.error("Get employees error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch employees."
    });
  }
};

// ADD NEW EMPLOYEE
export const addEmployee = async (
  req: Request,
  res: Response
) => {
  try {
    const {
      name,
      designation,
      email,
      phone,
      username,
      password
    } = req.body;

    if (
      !name?.trim() ||
      !email?.trim() ||
      !username?.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email, username and password are required."
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 6 characters."
      });
    }

    const companyUsername = await pool.query(
      "SELECT 1 FROM company_users WHERE LOWER(username) = LOWER($1) LIMIT 1",
      [username.trim()]
    );
    if (companyUsername.rows.length > 0) {
      return res.status(409).json({ success: false, message: "This username is already in use." });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    // Generate the employee ID using the database sequence.
    const result = await pool.query(
      `WITH next_employee AS (
         SELECT nextval(
           pg_get_serial_sequence('employees', 'id')
         ) AS id
       )
       INSERT INTO employees (
         id,
         employee_id,
         name,
         designation,
         email,
         phone,
         username,
         password_hash,
         status
       )
       SELECT
         id,
         'EMP-' || id,
         $1,
         $2,
         $3,
         $4,
         $5,
         $6,
         'Active'
       FROM next_employee
       RETURNING
         id,
         employee_id AS "employeeId",
         name,
         designation,
         email,
         phone,
         username,
         status,
         joined_date AS "joinedDate"`,
      [
        name.trim(),
        designation?.trim() || "Employee",
        email.trim().toLowerCase(),
        phone?.trim() || null,
        username.trim(),
        passwordHash
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Employee created successfully.",
      employee: {
        ...result.rows[0],
        password
      }
    });
  } catch (error: any) {
    console.error("Add employee error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Email, username or employee ID already exists."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create employee."
    });
  }
};

// UPDATE EMPLOYEE CREDENTIALS
export const updateEmployeeCredentials = async (
  req: Request,
  res: Response
) => {
  try {
    const { id } = req.params;
    const { username, password } = req.body;

    if (!username?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Username and password are required."
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 6 characters."
      });
    }

    const companyUsername = await pool.query(
      "SELECT 1 FROM company_users WHERE LOWER(username) = LOWER($1) LIMIT 1",
      [username.trim()]
    );
    if (companyUsername.rows.length > 0) {
      return res.status(409).json({ success: false, message: "This username is already in use." });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `UPDATE employees
       SET
         username = $1,
         password_hash = $2,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING
         id,
         employee_id AS "employeeId",
         name,
         username`,
      [username.trim(), passwordHash, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Employee not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: "Employee username and password updated successfully.",
      employee: result.rows[0]
    });

  } catch (error: any) {
    console.error("Update employee credentials error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This username is already in use."
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update employee credentials."
    });
  }
};



// BAN OR ACTIVATE EMPLOYEE
export const updateEmployeeStatus = async (
  req: Request,
  res: Response
) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!["Active", "Banned"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Banned."
      });
    }

    const result = await pool.query(
      `UPDATE employees
       SET
         status = $1,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING
         id,
         employee_id AS "employeeId",
         name,
         status`,
      [status, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Employee not found."
      });
    }

    return res.status(200).json({
      success: true,
      message: `Employee status changed to ${status}.`,
      employee: result.rows[0]
    });
  } catch (error) {
    console.error("Update employee status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update employee status."
    });
  }
};
