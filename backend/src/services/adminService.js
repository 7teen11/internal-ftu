import fs from 'node:fs';
import path from 'node:path';
import { db } from '../config/database.js';
import { UPLOADS_DIR } from '../config/paths.js';

export function createUser(eid, name, shift = 'Morning', role = 'User') {
  const result = db
    .prepare(`
      INSERT INTO Users (eid, name, shift, role, is_active)
      VALUES (?, ?, ?, ?, 1)
    `)
    .run(eid, name, shift, role);

  return db
    .prepare('SELECT id, eid, name, shift, role, is_active, created_at FROM Users WHERE id = ?')
    .get(result.lastInsertRowid);
}

export function deleteUser(userId) {
  const user = db.prepare('SELECT eid FROM Users WHERE id = ?').get(userId);
  if (user && user.eid.toUpperCase() === 'SUPERB22') {
    throw new Error('Cannot delete Super Administrator account');
  }

  return db.prepare('DELETE FROM Users WHERE id = ?').run(userId);
}

export function deleteGroupMessage(messageId) {
  const msg = db.prepare('SELECT group_id, recipient_id FROM Messages WHERE id = ?').get(messageId);
  if (!msg) {
    throw new Error('Message not found');
  }
  if (!msg.group_id) {
    throw new Error('Direct 1-on-1 messages are strictly confidential and cannot be deleted by Admin');
  }

  db.prepare(`
    UPDATE Messages
    SET is_deleted = 1
    WHERE id = ?
  `).run(messageId);

  return { message_id: messageId, group_id: msg.group_id };
}

export function deleteGroup(groupId) {
  const group = db.prepare('SELECT id FROM Groups WHERE id = ?').get(groupId);
  if (!group) {
    throw new Error('Group not found');
  }

  // Remove uploaded attachment files belonging to this group from disk (legacy file_path + attachments[])
  const rows = db
    .prepare('SELECT file_path, attachments FROM Messages WHERE group_id = ? AND (file_path IS NOT NULL OR attachments IS NOT NULL)')
    .all(groupId);
  const pathsToDelete = new Set();
  for (const row of rows) {
    if (row.file_path) pathsToDelete.add(path.basename(row.file_path));
    if (row.attachments) {
      try {
        const list = JSON.parse(row.attachments);
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item?.file_path) pathsToDelete.add(path.basename(item.file_path));
          }
        }
      } catch {}
    }
  }
  for (const filename of pathsToDelete) {
    try {
      fs.unlinkSync(path.join(UPLOADS_DIR, filename));
    } catch {}
  }

  db.prepare('DELETE FROM Messages WHERE group_id = ?').run(groupId);
  db.prepare('DELETE FROM Groups WHERE id = ?').run(groupId);

  return { group_id: groupId };
}
