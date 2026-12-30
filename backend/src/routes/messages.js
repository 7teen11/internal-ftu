import express from 'express';
import { authenticate } from '../middleware/auth.js';
import {
  getDirectMessages,
  getGroupMessages,
  canAccessGroup,
  deleteMessageByUser
} from '../services/chatService.js';

const router = express.Router();

// GET /api/messages/direct/:otherUserId - Get private 1-on-1 messages (including self-chat)
router.get('/direct/:otherUserId', authenticate, (req, res) => {
  try {
    const otherUserId = Number.parseInt(req.params.otherUserId, 10);
    if (!Number.isInteger(otherUserId)) {
      return res.status(400).json({ error: 'Invalid user ID' });
    }

    res.json(getDirectMessages(req.user.id, otherUserId));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/messages/group/:groupId - Get group chat messages (members or Admin only)
router.get('/group/:groupId', authenticate, (req, res) => {
  try {
    const groupId = Number.parseInt(req.params.groupId, 10);
    if (!Number.isInteger(groupId)) {
      return res.status(400).json({ error: 'Invalid group ID' });
    }

    if (!canAccessGroup(groupId, req.user)) {
      return res.status(403).json({ error: 'Access denied to this group' });
    }

    res.json(getGroupMessages(groupId));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/messages/:id - Delete own direct/group message (or any group message if Admin)
router.delete('/:id', authenticate, (req, res) => {
  try {
    const messageId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(messageId)) {
      return res.status(400).json({ error: 'Invalid message ID' });
    }

    const result = deleteMessageByUser(messageId, req.user);

    const io = req.app.get('io');
    if (io) {
      if (result.group_id) {
        io.to(`group_${result.group_id}`).emit('message_deleted', result);
      } else {
        io.to(`user_${result.sender_id}`).emit('message_deleted', result);
        if (result.recipient_id && result.recipient_id !== result.sender_id) {
          io.to(`user_${result.recipient_id}`).emit('message_deleted', result);
        }
      }
    }

    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

export default router;
