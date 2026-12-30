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

    // 1. Direct Message event
    socket.on('send_direct_message', (payload, callback) => {
      try {
        const { recipient_id, content, file_path, file_name, file_size, file_mime } = payload || {};
        if (!recipient_id) return;

        const savedMsg = saveDirectMessage(userId, recipient_id, content, {
          path: file_path,
          name: file_name,
          size: file_size,
          mime: file_mime
        });

        io.to(`user_${recipient_id}`).emit('new_direct_message', savedMsg);
        io.to(`user_${userId}`).emit('new_direct_message', savedMsg);

        io.to(`user_${recipient_id}`).emit('notification_bell_alert', {
          type: 'DirectMessage',
          title: `New Message from ${user.name}`,
          body: content || (file_name ? `Sent an attachment: ${file_name}` : 'New message'),
          reference_id: userId,
          play_sound: true
        });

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
        const { group_id, content, file_path, file_name, file_size, file_mime } = payload || {};
        const groupId = Number.parseInt(group_id, 10);
        if (!Number.isInteger(groupId)) return;

        if (!canAccessGroup(groupId, user)) {
          if (typeof callback === 'function') {
            callback({ error: 'Access denied to this group' });
          }
          return;
        }

        const savedMsg = saveGroupMessage(groupId, userId, content, {
          path: file_path,
          name: file_name,
          size: file_size,
          mime: file_mime
        });

        io.to(`group_${groupId}`).emit('new_group_message', savedMsg);

        socket.to(`group_${groupId}`).emit('notification_bell_alert', {
          type: 'GroupMessage',
          title: `Group Message from ${user.name}`,
          body: content || (file_name ? `Shared a file: ${file_name}` : 'New group message'),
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

    // Join newly created or invited group (only if user is a member or Admin)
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
