import express from 'express';
import { getPublicRoster, authenticateUser, clearSession } from '../services/userService.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// GET /api/auth/roster - Public roster for login autocomplete
router.get('/roster', (req, res) => {
  try {
    res.json(getPublicRoster());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login - Login with name & password/EID
router.post('/login', (req, res) => {
  try {
    const { name, password } = req.body;
    if (!name || !password) {
      return res.status(400).json({ error: 'Name and password/EID are required' });
    }

    const authResult = authenticateUser(name.trim(), password.trim());
    if (!authResult.success) {
      return res.status(401).json({ error: authResult.error });
    }

    // Immediately disconnect any prior active socket for this account
    const io = req.app.get('io');
    if (io) {
      const room = `user_${authResult.user.id}`;
      io.to(room).emit('session_terminated', {
        reason: 'Your account was logged in from another device or browser window.'
      });
      io.in(room).disconnectSockets(true);
    }

    res.setHeader(
      'Set-Cookie',
      `ftu_session=${encodeURIComponent(authResult.token)}; HttpOnly; SameSite=Lax; Path=/`
    );

    res.json({
      token: authResult.token,
      user: authResult.user
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me - Verify current session
router.get('/me', authenticate, (req, res) => {
  res.json({
    id: req.user.id,
    eid: req.user.eid,
    name: req.user.name,
    shift: req.user.shift,
    role: req.user.role
  });
});

// POST /api/auth/logout - End session and disconnect live sockets
router.post('/logout', authenticate, (req, res) => {
  try {
    clearSession(req.user.id);

    const io = req.app.get('io');
    if (io) {
      io.in(`user_${req.user.id}`).disconnectSockets(true);
    }

    res.setHeader('Set-Cookie', 'ftu_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
