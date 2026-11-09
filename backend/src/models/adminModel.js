// src/models/adminModel.js
// ─────────────────────────────────────────────────────────
//  Raw SQL queries for the admins table.
//  Controllers call these functions — they never write SQL directly.
//  This separation means if we change DB structure, we only
//  update the model, not every controller.
// ─────────────────────────────────────────────────────────
import { query } from '../config/db.js';

// Find admin by email (used during login)
export async function findAdminByEmail(email) {
  const result = await query(
    'SELECT * FROM admins WHERE email = $1 AND is_active = TRUE',
    [email.toLowerCase()]
  );
  return result.rows[0] || null;
}

// Find admin by ID (used to verify token is still valid)
export async function findAdminById(id) {
  const result = await query(
    'SELECT id, full_name, email, role, is_active, created_at FROM admins WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

// Create a new admin (superadmin only)
export async function createAdmin({ full_name, email, password_hash, role = 'admin' }) {
  const result = await query(
    `INSERT INTO admins (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, full_name, email, role, created_at`,
    [full_name, email.toLowerCase(), password_hash, role]
  );
  return result.rows[0];
}

// List all admins (superadmin dashboard)
export async function listAdmins() {
  const result = await query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM admins ORDER BY created_at DESC`
  );
  return result.rows;
}

// Deactivate an admin account
export async function deactivateAdmin(id) {
  const result = await query(
    `UPDATE admins SET is_active = FALSE WHERE id = $1
     RETURNING id, email, is_active`,
    [id]
  );
  return result.rows[0] || null;
}
