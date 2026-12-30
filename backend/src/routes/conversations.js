import express from 'express';
import { authenticate } from '../middleware/auth.js';
import { getUnifiedConversations, markConversationRead } from '../services/chatService.js';

const router = express.Router();

// GET /api/conversations - Unified conversation list (Saved Messages + Direct + Groups)
router.get('/', authenticate, (req, res) => {
  try {
    res.json(getUnifiedConversations(req.user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/conversations/read - Persist read state for a direct or group conversation
router.post('/read', authenticate, (req, res) => {
  try {
    const { type, id } = req.body || {};
    const targetId = Number.parseInt(id, 10);
    if (!type || !Number.isInteger(targetId)) {
      return res.status(400).json({ error: 'Valid conversation type and numeric id are required' });
    }

    const result = markConversationRead(req.user, type, targetId);
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

export default router;
