import crypto from 'node:crypto';
import { db } from '../config/database.js';

// Public roster for login page - strictly hides EID (since EID is password)
export function getPublicRoster() {
  return db
    .prepare(`
      SELECT id, name, shift, role
      FROM Users
      WHERE is_active = 1
      ORDER BY role DESC, shift ASC, name ASC
    `)
    .all();
}

// Authenticated full directory for internal staff directory
export function getFullDirectory() {
  return db
    .prepare(`
      SELECT id, eid, name, shift, role
      FROM Users
      WHERE is_active = 1
      ORDER BY role DESC, shift ASC, name ASC
    `)
    .all();
}

export function authenticateUser(name, password) {
  const user = db
    .prepare(`
      SELECT id, eid, name, shift, role, is_active
      FROM Users
      WHERE name = ? AND is_active = 1
    `)
    .get(name);

  if (!user) {
    return { success: false, error: 'Employee not found' };
  }

  const isSuperAdmin = user.eid.toUpperCase() === 'SUPERB22';
  const expectedPassword = isSuperAdmin
    ? process.env.SUPER_ADMIN_PASSWORD || 'Super123'
    : user.eid;

  if (password !== expectedPassword) {
    return { success: false, error: 'Invalid password' };
  }

  const token = 'sess_' + crypto.randomBytes(24).toString('hex');

  db.prepare(`
    UPDATE Users
    SET current_session_token = ?
    WHERE id = ?
  `).run(token, user.id);

  return {
    success: true,
    token,
    user: {
      id: user.id,
      eid: user.eid,
      name: user.name,
      shift: user.shift,
      role: user.role
    }
  };
}

export function getUserById(id) {
  return db
    .prepare(`
      SELECT id, eid, name, shift, role, is_active, current_session_token
      FROM Users
      WHERE id = ?
    `)
    .get(id);
}

export function getUserByToken(token) {
  return db
    .prepare(`
      SELECT id, eid, name, shift, role, is_active
      FROM Users
      WHERE current_session_token = ? AND is_active = 1
    `)
    .get(token);
}

export function clearSession(userId) {
  db.prepare(`
    UPDATE Users
    SET current_session_token = NULL
    WHERE id = ?
  `).run(userId);
}
