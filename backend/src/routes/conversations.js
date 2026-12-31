import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getUnifiedConversations,
  markConversationRead,
  deleteConversation
} from '../services/chatService.js';

const router = express.Router();

// GET /api/conversations - Unified conversation list (Private + Groups)
router.get('/', authenticate, (req, res) => {
  try {
    res.json(getUnifiedConversations(req.user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/conversations/read - Persist read state for a private or group conversation
router.post('/read', authenticate, (req, res) => {
  try {
    const { type, id } = req.body || {};
    const targetId = Number.parseInt(id, 10);
    if (!type || !Number.isInteger(targetId)) {
      return res.status(400).json({ error: 'Valid conversation type and numeric id are required' });
    }

    res.json(markConversationRead(req.user, type, targetId));
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// DELETE /api/conversations/:type/:id - Delete private conversation or leave/delete group conversation
router.delete('/:type/:id', authenticate, (req, res) => {
  try {
    const { type } = req.params;
    const targetId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(targetId)) {
      return res.status(400).json({ error: 'Invalid conversation ID' });
    }

    const result = deleteConversation(req.user, type, targetId);

    const io = req.app.get('io');
    if (io) {
      if (type === 'direct') {
        io.to(`user_${req.user.id}`).emit('conversation_deleted', { type: 'direct', id: targetId });
        if (targetId !== req.user.id) {
          io.to(`user_${targetId}`).emit('conversation_deleted', { type: 'direct', id: req.user.id });
        }
      } else if (type === 'group') {
        io.in(`user_${req.user.id}`).socketsLeave(`group_${targetId}`);
        if (result.removedGroup) {
          io.to(`group_${targetId}`).emit('group_deleted', { group_id: targetId });
          io.to(`user_${req.user.id}`).emit('group_deleted', { group_id: targetId });
        } else if (result.updatedGroup) {
          io.to(`user_${req.user.id}`).emit('conversation_deleted', { type: 'group', id: targetId });
          io.to(`group_${targetId}`).emit('group_updated', result.updatedGroup);
        }
      }
    }

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

export default router;
