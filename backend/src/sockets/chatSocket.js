import { getUserByToken } from '../services/userService.js';
import {
  saveDirectMessage,
  saveGroupMessage,
  getUserGroups,
  canAccessGroup
} from '../services/chatService.js';

const activeUserSockets = new Map();

export function setupChatSockets(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Authentication token required'));
    }

    const user = getUserByToken(token);
    if (!user) {
      return next(new Error('Invalid or expired session'));
    }

    socket.user = user;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    const userId = user.id;

    if (activeUserSockets.has(userId)) {
      const oldSocketId = activeUserSockets.get(userId);
      if (oldSocketId !== socket.id) {
        io.to(oldSocketId).emit('session_terminated', {
          reason: 'Your account was logged in from another device or browser window.'
        });
        const oldSocket = io.sockets.sockets.get(oldSocketId);
        if (oldSocket) {
          oldSocket.disconnect(true);
        }
      }
    }

    activeUserSockets.set(userId, socket.id);
    socket.join(`user_${userId}`);

    try {
      const userGroups = getUserGroups(userId, user.role);
      userGroups.forEach((g) => {
        socket.join(`group_${g.id}`);
      });
    } catch (e) {
      console.error('Error joining user groups:', e);
    }

    io.emit('online_users', Array.from(activeUserSockets.keys()));

    // 1. Direct Message event (supports Saved Messages when recipient_id === userId)
    socket.on('send_direct_message', (payload, callback) => {
      try {
        const {
          recipient_id,
          content,
          content_html,
          attachments,
          file_path,
          file_name,
          file_size,
          file_mime
        } = payload || {};
        const recipientId = Number.parseInt(recipient_id, 10);
        if (!Number.isInteger(recipientId)) return;

        const savedMsg = saveDirectMessage(userId, recipientId, content, {
          content_html,
          attachments,
          path: file_path,
          name: file_name,
          size: file_size,
          mime: file_mime
        });

        const isSelf = recipientId === userId;
        io.to(`user_${userId}`).emit('new_direct_message', savedMsg);

        if (!isSelf) {
          io.to(`user_${recipientId}`).emit('new_direct_message', savedMsg);

          const attachCount = savedMsg.attachments?.length || 0;
          const bodyPreview =
            savedMsg.content ||
            (attachCount > 1
              ? `Sent ${attachCount} attachments`
              : attachCount === 1
              ? `Sent an attachment: ${savedMsg.attachments[0].file_name}`
              : 'New message');

          io.to(`user_${recipientId}`).emit('notification_bell_alert', {
            type: 'DirectMessage',
            title: `New Message from ${user.name}`,
            body: bodyPreview,
            reference_id: userId,
            play_sound: true
          });
        }

        if (typeof callback === 'function') {
          callback({ success: true, message: savedMsg });
        }
      } catch (err) {
        console.error('send_direct_message error:', err);
        if (typeof callback === 'function') {
          callback({ error: err.message });
        }
      }
    });

    // 2. Group Message event (members or Admin only)
    socket.on('send_group_message', (payload, callback) => {
      try {
        const {
          group_id,
          content,
          content_html,
          attachments,
          file_path,
          file_name,
          file_size,
          file_mime
        } = payload || {};
        const groupId = Number.parseInt(group_id, 10);
        if (!Number.isInteger(groupId)) return;

        if (!canAccessGroup(groupId, user)) {
          if (typeof callback === 'function') {
            callback({ error: 'Access denied to this group' });
          }
          return;
        }

        const savedMsg = saveGroupMessage(groupId, userId, content, {
          content_html,
          attachments,
          path: file_path,
          name: file_name,
          size: file_size,
          mime: file_mime
        });

        io.to(`group_${groupId}`).emit('new_group_message', savedMsg);

        const attachCount = savedMsg.attachments?.length || 0;
        const bodyPreview =
          savedMsg.content ||
          (attachCount > 1
            ? `Shared ${attachCount} files`
            : attachCount === 1
            ? `Shared a file: ${savedMsg.attachments[0].file_name}`
            : 'New group message');

        socket.to(`group_${groupId}`).emit('notification_bell_alert', {
          type: 'GroupMessage',
          title: `Group Message from ${user.name}`,
          body: bodyPreview,
          reference_id: groupId,
          play_sound: true
        });

        if (typeof callback === 'function') {
          callback({ success: true, message: savedMsg });
        }
      } catch (err) {
        console.error('send_group_message error:', err);
        if (typeof callback === 'function') {
          callback({ error: err.message });
        }
      }
    });

    socket.on('join_group_room', ({ group_id } = {}) => {
      const groupId = Number.parseInt(group_id, 10);
      if (Number.isInteger(groupId) && canAccessGroup(groupId, user)) {
        socket.join(`group_${groupId}`);
      }
    });

    socket.on('disconnect', () => {
      if (activeUserSockets.get(userId) === socket.id) {
        activeUserSockets.delete(userId);
      }
      io.emit('online_users', Array.from(activeUserSockets.keys()));
    });
  });
}
