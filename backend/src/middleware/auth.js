import { db } from '../config/database.js';

function extractSessionToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const [key, ...rest] = part.trim().split('=');
      if (key === 'ftu_session') {
        return decodeURIComponent(rest.join('='));
      }
    }
  }

  return null;
}

export function authenticate(req, res, next) {
  const token = extractSessionToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const user = db
    .prepare(`
      SELECT id, eid, name, shift, role, is_active, current_session_token
      FROM Users
      WHERE current_session_token = ? AND is_active = 1
    `)
    .get(token);

  if (!user) {
    return res.status(401).json({ error: 'Invalid or revoked session. Please log in again.' });
  }

  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'Admin') {
    return res.status(403).json({ error: 'Admin privileges required' });
  }
  next();
}
