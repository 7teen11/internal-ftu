import { db } from '../config/database.js';
import { sanitizeMessageHtml } from '../utils/htmlSanitizer.js';

function normalizeAttachmentsInput(fileOrOptions) {
  if (!fileOrOptions) return [];

  if (Array.isArray(fileOrOptions.attachments) && fileOrOptions.attachments.length > 0) {
    return fileOrOptions.attachments
      .filter((a) => a && a.file_path)
      .map((a) => ({
        file_path: a.file_path,
        file_name: a.file_name || 'attachment',
        file_size: Number(a.file_size) || 0,
        file_mime: a.file_mime || 'application/octet-stream'
      }));
  }

  const singlePath = fileOrOptions.path || fileOrOptions.file_path;
  if (singlePath) {
    return [
      {
        file_path: singlePath,
        file_name: fileOrOptions.name || fileOrOptions.file_name || 'attachment',
        file_size: Number(fileOrOptions.size || fileOrOptions.file_size) || 0,
        file_mime: fileOrOptions.mime || fileOrOptions.file_mime || 'application/octet-stream'
      }
    ];
  }

  return [];
}

export function normalizeMessageRow(row) {
  if (!row) return null;

  let attachments = [];
  if (row.attachments) {
    try {
      const parsed = JSON.parse(row.attachments);
      if (Array.isArray(parsed)) attachments = parsed;
    } catch {}
  }

  if (attachments.length === 0 && row.file_path) {
    attachments = [
      {
        file_path: row.file_path,
        file_name: row.file_name || 'attachment',
        file_size: row.file_size || 0,
        file_mime: row.file_mime || 'application/octet-stream'
      }
    ];
  }

  return {
    ...row,
    attachments
  };
}

function buildMessagePreview(row) {
  if (!row) return null;
  const normalized = normalizeMessageRow(row);
  const text = (normalized.content || '').replace(/\s+/g, ' ').trim();
  const count = normalized.attachments.length;
  let preview = text;

  if (!preview && count > 0) {
    if (count === 1) {
      const first = normalized.attachments[0];
      preview = first.file_mime?.startsWith('image/')
        ? `Image: ${first.file_name}`
        : `File: ${first.file_name}`;
    } else {
      preview = `${count} attachments`;
    }
  }

  return {
    id: normalized.id,
    preview: preview.slice(0, 120),
    sender_id: normalized.sender_id,
    sender_name: normalized.sender_name || '',
    created_at: normalized.created_at,
    has_attachments: count > 0
  };
}

function prepareContentPayload(content, options) {
  const rawHtml = options?.contentHtml || options?.content_html || null;
  if (rawHtml) {
    const { html, plainText } = sanitizeMessageHtml(rawHtml);
    return {
      content: plainText || (content || '').trim(),
      contentHtml: html
    };
  }
  return {
    content: (content || '').trim(),
    contentHtml: null
  };
}

export function getDirectMessages(user1Id, user2Id, limit = 100) {
  const rows = db
    .prepare(`
      SELECT m.id, m.sender_id, m.recipient_id, m.content, m.content_html,
             m.attachments, m.file_path, m.file_name, m.file_size, m.file_mime,
             m.is_read, m.is_pinned, m.created_at,
             u.name as sender_name, u.eid as sender_eid
      FROM Messages m
      JOIN Users u ON m.sender_id = u.id
      WHERE (
        (m.sender_id = ? AND m.recipient_id = ?) OR
        (m.sender_id = ? AND m.recipient_id = ?)
      ) AND m.is_deleted = 0
      ORDER BY m.id DESC
      LIMIT ?
    `)
    .all(user1Id, user2Id, user2Id, user1Id, limit);
  return rows.reverse().map(normalizeMessageRow);
}

export function saveDirectMessage(senderId, recipientId, content, options = null) {
  const { content: cleanText, contentHtml } = prepareContentPayload(content, options);
  const attachments = normalizeAttachmentsInput(options);
  const first = attachments[0] || null;
  const isSelf = senderId === recipientId;

  const result = db
    .prepare(`
      INSERT INTO Messages (
        sender_id, recipient_id, content, content_html, attachments,
        file_path, file_name, file_size, file_mime,
        is_read, is_deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `)
    .run(
      senderId,
      recipientId,
      cleanText,
      contentHtml,
      attachments.length > 0 ? JSON.stringify(attachments) : null,
      first?.file_path || null,
      first?.file_name || null,
      first?.file_size || null,
      first?.file_mime || null,
      isSelf ? 1 : 0
    );

  const row = db
    .prepare(`
      SELECT m.*, u.name as sender_name, u.eid as sender_eid
      FROM Messages m
      JOIN Users u ON m.sender_id = u.id
      WHERE m.id = ?
    `)
    .get(result.lastInsertRowid);
  return normalizeMessageRow(row);
}

export function getGroupMessages(groupId, limit = 100) {
  const rows = db
    .prepare(`
      SELECT m.id, m.sender_id, m.group_id, m.content, m.content_html,
             m.attachments, m.file_path, m.file_name, m.file_size, m.file_mime,
             m.is_deleted, m.is_pinned, m.created_at,
             u.name as sender_name, u.eid as sender_eid
      FROM Messages m
      JOIN Users u ON m.sender_id = u.id
      WHERE m.group_id = ? AND m.is_deleted = 0
      ORDER BY m.id DESC
      LIMIT ?
    `)
    .all(groupId, limit);
  return rows.reverse().map(normalizeMessageRow);
}

export function saveGroupMessage(groupId, senderId, content, options = null) {
  const { content: cleanText, contentHtml } = prepareContentPayload(content, options);
  const attachments = normalizeAttachmentsInput(options);
  const first = attachments[0] || null;

  const result = db
    .prepare(`
      INSERT INTO Messages (
        group_id, sender_id, content, content_html, attachments,
        file_path, file_name, file_size, file_mime,
        is_deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `)
    .run(
      groupId,
      senderId,
      cleanText,
      contentHtml,
      attachments.length > 0 ? JSON.stringify(attachments) : null,
      first?.file_path || null,
      first?.file_name || null,
      first?.file_size || null,
      first?.file_mime || null
    );

  // Mark sender's own read cursor up to this message
  db.prepare(`
    INSERT INTO GroupReadState (group_id, user_id, last_read_message_id)
    VALUES (?, ?, ?)
    ON CONFLICT(group_id, user_id) DO UPDATE SET last_read_message_id = MAX(last_read_message_id, excluded.last_read_message_id)
  `).run(groupId, senderId, result.lastInsertRowid);

  const row = db
    .prepare(`
      SELECT m.*, u.name as sender_name, u.eid as sender_eid
      FROM Messages m
      JOIN Users u ON m.sender_id = u.id
      WHERE m.id = ?
    `)
    .get(result.lastInsertRowid);
  return normalizeMessageRow(row);
}

export function getGroupById(groupId) {
  return db.prepare('SELECT * FROM Groups WHERE id = ?').get(groupId);
}

export function canAccessGroup(groupId, user) {
  if (!user) return false;
  const group = getGroupById(groupId);
  if (!group) return false;
  if (user.role === 'Admin') return true;
  try {
    const members = JSON.parse(group.members || '[]');
    return Array.isArray(members) && members.includes(user.id);
  } catch {
    return false;
  }
}

export function getUserGroups(userId, userRole = 'User') {
  const allGroups = db
    .prepare(`
      SELECT id, name, created_by, members, created_at
      FROM Groups
      ORDER BY created_at DESC
    `)
    .all();

  if (userRole === 'Admin') {
    return allGroups;
  }

  return allGroups.filter((g) => {
    try {
      const memberList = JSON.parse(g.members || '[]');
      return memberList.includes(userId);
    } catch {
      return false;
    }
  });
}

export function createGroup(name, createdBy, memberIds = []) {
  const uniqueMembers = Array.from(new Set([createdBy, ...memberIds]));
  const result = db
    .prepare(`
      INSERT INTO Groups (name, created_by, members)
      VALUES (?, ?, ?)
    `)
    .run(name, createdBy, JSON.stringify(uniqueMembers));

  return getGroupById(result.lastInsertRowid);
}

export function addGroupMembers(groupId, memberIds = []) {
  const group = getGroupById(groupId);
  if (!group) return null;

  let existing = [];
  try {
    existing = JSON.parse(group.members || '[]');
  } catch {
    existing = [];
  }

  const updated = Array.from(new Set([...existing, ...memberIds]));
  db.prepare('UPDATE Groups SET members = ? WHERE id = ?').run(JSON.stringify(updated), groupId);

  return getGroupById(groupId);
}

export function markConversationRead(user, type, targetId) {
  if (type === 'direct' || type === 'saved') {
    db.prepare(`
      UPDATE Messages
      SET is_read = 1
      WHERE sender_id = ? AND recipient_id = ? AND group_id IS NULL AND is_read = 0
    `).run(targetId, user.id);
    return { success: true };
  }

  if (type === 'group') {
    if (!canAccessGroup(targetId, user)) {
      const err = new Error('Access denied to this group');
      err.statusCode = 403;
      throw err;
    }
    const latest = db
      .prepare('SELECT COALESCE(MAX(id), 0) as max_id FROM Messages WHERE group_id = ? AND is_deleted = 0')
      .get(targetId);

    db.prepare(`
      INSERT INTO GroupReadState (group_id, user_id, last_read_message_id)
      VALUES (?, ?, ?)
      ON CONFLICT(group_id, user_id) DO UPDATE SET last_read_message_id = MAX(last_read_message_id, excluded.last_read_message_id)
    `).run(targetId, user.id, latest?.max_id || 0);
    return { success: true };
  }

  const err = new Error('Invalid conversation type');
  err.statusCode = 400;
  throw err;
}

export function togglePinMessage(messageId, user) {
  const msg = db
    .prepare('SELECT * FROM Messages WHERE id = ? AND is_deleted = 0')
    .get(messageId);
  if (!msg) {
    const err = new Error('Message not found');
    err.statusCode = 404;
    throw err;
  }

  if (msg.group_id) {
    if (!canAccessGroup(msg.group_id, user)) {
      const err = new Error('Access denied to this group');
      err.statusCode = 403;
      throw err;
    }
  } else {
    const isParticipant = msg.sender_id === user.id || msg.recipient_id === user.id;
    if (!isParticipant) {
      const err = new Error('Access denied to this conversation');
      err.statusCode = 403;
      throw err;
    }
  }

  const nextPinned = msg.is_pinned ? 0 : 1;
  db.prepare('UPDATE Messages SET is_pinned = ? WHERE id = ?').run(nextPinned, messageId);

  const updated = db
    .prepare(`
      SELECT m.*, u.name as sender_name, u.eid as sender_eid
      FROM Messages m
      JOIN Users u ON m.sender_id = u.id
      WHERE m.id = ?
    `)
    .get(messageId);
  return normalizeMessageRow(updated);
}

export function getUnifiedConversations(user) {
  // 1. Pinned Saved Messages (Self) — includes ownerName & eid so searching yourself finds it
  const lastSavedRow = db
    .prepare(`
      SELECT m.*, u.name as sender_name
      FROM Messages m
      JOIN Users u ON m.sender_id = u.id
      WHERE m.sender_id = ? AND m.recipient_id = ? AND m.group_id IS NULL AND m.is_deleted = 0
      ORDER BY m.id DESC
      LIMIT 1
    `)
    .get(user.id, user.id);

  const saved = {
    key: `saved:${user.id}`,
    type: 'saved',
    id: user.id,
    name: 'Saved Messages',
    ownerName: user.name,
    eid: user.eid,
    shift: user.shift,
    role: user.role,
    lastMessage: buildMessagePreview(lastSavedRow),
    unreadCount: 0,
    updatedAt: lastSavedRow?.created_at || null
  };

  // 2. Direct conversations: ONLY colleagues with at least 1 message exchanged (not full employee roster)
  const activePartners = db
    .prepare(`
      SELECT DISTINCT u.id, u.eid, u.name, u.shift, u.role
      FROM Messages m
      JOIN Users u ON u.id = CASE WHEN m.sender_id = ? THEN m.recipient_id ELSE m.sender_id END
      WHERE m.group_id IS NULL
        AND m.is_deleted = 0
        AND (m.sender_id = ? OR m.recipient_id = ?)
        AND u.id != ?
        AND u.is_active = 1
    `)
    .all(user.id, user.id, user.id, user.id);

  const lastDirectStmt = db.prepare(`
    SELECT m.*, u.name as sender_name
    FROM Messages m
    JOIN Users u ON m.sender_id = u.id
    WHERE (
      (m.sender_id = ? AND m.recipient_id = ?) OR
      (m.sender_id = ? AND m.recipient_id = ?)
    ) AND m.group_id IS NULL AND m.is_deleted = 0
    ORDER BY m.id DESC
    LIMIT 1
  `);

  const unreadDirectStmt = db.prepare(`
    SELECT COUNT(*) as count
    FROM Messages
    WHERE sender_id = ? AND recipient_id = ? AND group_id IS NULL AND is_deleted = 0 AND is_read = 0
  `);

  const directItems = activePartners.map((col) => {
    const lastRow = lastDirectStmt.get(user.id, col.id, col.id, user.id);
    const unread = unreadDirectStmt.get(col.id, user.id)?.count || 0;
    return {
      key: `direct:${col.id}`,
      type: 'direct',
      id: col.id,
      name: col.name,
      eid: col.eid,
      shift: col.shift,
      role: col.role,
      lastMessage: buildMessagePreview(lastRow),
      unreadCount: unread,
      updatedAt: lastRow?.created_at || null
    };
  });

  // 3. Peer groups visible to user
  const groups = getUserGroups(user.id, user.role);
  const lastGroupStmt = db.prepare(`
    SELECT m.*, u.name as sender_name
    FROM Messages m
    JOIN Users u ON m.sender_id = u.id
    WHERE m.group_id = ? AND m.is_deleted = 0
    ORDER BY m.id DESC
    LIMIT 1
  `);

  const readCursorStmt = db.prepare(`
    SELECT last_read_message_id
    FROM GroupReadState
    WHERE group_id = ? AND user_id = ?
  `);

  const unreadGroupStmt = db.prepare(`
    SELECT COUNT(*) as count
    FROM Messages
    WHERE group_id = ? AND is_deleted = 0 AND id > ? AND sender_id != ?
  `);

  const groupItems = groups.map((g) => {
    let memberIds = [];
    try {
      memberIds = JSON.parse(g.members || '[]');
    } catch {}
    const lastRow = lastGroupStmt.get(g.id);
    const cursor = readCursorStmt.get(g.id, user.id)?.last_read_message_id || 0;
    const unread = unreadGroupStmt.get(g.id, cursor, user.id)?.count || 0;

    return {
      key: `group:${g.id}`,
      type: 'group',
      id: g.id,
      name: g.name,
      memberIds,
      lastMessage: buildMessagePreview(lastRow),
      unreadCount: unread,
      updatedAt: lastRow?.created_at || g.created_at
    };
  });

  // Sort combined list: conversations with activity first (newest DESC), then alphabetical
  const items = [...directItems, ...groupItems].sort((a, b) => {
    const aHasMsg = Boolean(a.lastMessage);
    const bHasMsg = Boolean(b.lastMessage);
    if (aHasMsg && !bHasMsg) return -1;
    if (!aHasMsg && bHasMsg) return 1;
    if (a.updatedAt && b.updatedAt && a.updatedAt !== b.updatedAt) {
      return a.updatedAt < b.updatedAt ? 1 : -1;
    }
    return a.name.localeCompare(b.name);
  });

  return { saved, items };
}
