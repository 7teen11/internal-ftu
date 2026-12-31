import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate tests completely from live data/chat.db and data/uploads/
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ftu-chat-test-'));
process.env.FTU_DATA_DIR = tempRoot;
process.env.FTU_DB_PATH = path.join(tempRoot, 'test.db');
process.env.FTU_UPLOADS_DIR = path.join(tempRoot, 'uploads');

const { db, initDatabase } = await import('../src/config/database.js');
const { server } = await import('../src/server.js');
const { getPublicRoster, getFullDirectory, authenticateUser, getUserById } = await import(
  '../src/services/userService.js'
);
const {
  saveDirectMessage,
  getDirectMessages,
  createGroup,
  addGroupMembers,
  getUserGroups,
  saveGroupMessage,
  getGroupMessages
} = await import('../src/services/chatService.js');
const { getAllAnnouncements, createAnnouncement, acknowledgeAnnouncement } = await import(
  '../src/services/mustreadService.js'
);
const { deleteGroupMessage, deleteGroup } = await import('../src/services/adminService.js');

describe('Internal FTU Chat Monolith Full System Tests', () => {
  let serverInstance;
  let baseUrl;

  before(async () => {
    initDatabase();
    await new Promise((resolve) => {
      serverInstance = server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = serverInstance.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => serverInstance.close(resolve));
    try {
      db.close();
    } catch {}
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  test('Database contains 48 pre-seeded employees; public roster strictly hides EID', () => {
    const roster = getPublicRoster();
    assert.strictEqual(roster.length >= 48, true, `Expected >= 48 employees, got ${roster.length}`);
    assert.strictEqual(roster[0].eid, undefined, 'Public roster must not leak EID');

    const admin = roster.find((u) => u.name === 'Super Administrator');
    assert.ok(admin);
    assert.strictEqual(admin.role, 'Admin');

    const directory = getFullDirectory();
    assert.ok(directory.find((u) => u.eid === 'SuperB22'));
  });

  test('Super Administrator login with Super123 succeeds', () => {
    const auth = authenticateUser('Super Administrator', 'Super123');
    assert.strictEqual(auth.success, true);
    assert.ok(auth.token.startsWith('sess_'));
    assert.strictEqual(auth.user.eid, 'SuperB22');
    assert.strictEqual(auth.user.role, 'Admin');
  });

  test('Standard employee login with EID succeeds and wrong password is rejected', () => {
    const ok = authenticateUser('Kevin Thach', '909');
    assert.strictEqual(ok.success, true);
    assert.strictEqual(ok.user.role, 'User');

    const bad = authenticateUser('Kevin Thach', 'wrong_password');
    assert.strictEqual(bad.success, false);
    assert.strictEqual(bad.error, 'Invalid password');
  });

  test('Single session enforcement: new login updates session token', () => {
    const first = authenticateUser('Kevin Thach', '909');
    const second = authenticateUser('Kevin Thach', '909');

    assert.notStrictEqual(first.token, second.token);
    const user = getUserById(second.user.id);
    assert.strictEqual(user.current_session_token, second.token);
  });

  test('MustRead announcements can be created, queried, and acknowledged', () => {
    const admin = db.prepare("SELECT id FROM Users WHERE eid = 'SuperB22'").get();
    const staff = db.prepare("SELECT id FROM Users WHERE eid = '909'").get();
    const announcement = createAnnouncement(
      'Shift Safety Protocol',
      'All team members must wear safety gear.',
      admin.id
    );
    assert.ok(announcement.id);

    const acked = acknowledgeAnnouncement(announcement.id, staff.id);
    assert.strictEqual(JSON.parse(acked.acknowledged_by).includes(staff.id), true);

    const list = getAllAnnouncements();
    assert.strictEqual(list.some((a) => a.id === announcement.id), true);
  });

  test('Direct messaging returns the NEWEST 100 messages in chronological order', () => {
    const admin = db.prepare("SELECT id FROM Users WHERE eid = 'SuperB22'").get();
    const user = db.prepare("SELECT id FROM Users WHERE eid = '909'").get();

    for (let i = 1; i <= 105; i++) {
      saveDirectMessage(admin.id, user.id, `msg-${i}`);
    }

    const history = getDirectMessages(admin.id, user.id, 100);
    assert.strictEqual(history.length, 100);
    assert.strictEqual(history[0].content, 'msg-6');
    assert.strictEqual(history[99].content, 'msg-105');
  });

  test('Peer group access control blocks non-members (403) and allows members & Admins (200)', async () => {
    const user1 = authenticateUser('Kevin Thach', '909');
    const user2 = authenticateUser('Quang Dieu Dang', '1190');
    const outsider = authenticateUser('Terrance Tsai', '1891');
    const admin = authenticateUser('Super Administrator', 'Super123');

    const group = createGroup('Private Shift Group', user1.user.id, [user1.user.id, user2.user.id]);
    saveGroupMessage(group.id, user1.user.id, 'Shift starting now.');

    const outsiderRes = await fetch(`${baseUrl}/api/messages/group/${group.id}`, {
      headers: { Authorization: `Bearer ${outsider.token}` }
    });
    assert.strictEqual(outsiderRes.status, 403);

    const memberRes = await fetch(`${baseUrl}/api/messages/group/${group.id}`, {
      headers: { Authorization: `Bearer ${user2.token}` }
    });
    assert.strictEqual(memberRes.status, 200);

    const adminRes = await fetch(`${baseUrl}/api/messages/group/${group.id}`, {
      headers: { Authorization: `Bearer ${admin.token}` }
    });
    assert.strictEqual(adminRes.status, 200);

    const updated = addGroupMembers(group.id, [outsider.user.id]);
    assert.strictEqual(JSON.parse(updated.members).includes(outsider.user.id), true);
    assert.strictEqual(getUserGroups(admin.user.id, 'Admin').some((g) => g.id === group.id), true);
  });

  test('Admin moderation can delete group message & clean up group files, but cannot delete direct messages', () => {
    const user1 = db.prepare("SELECT id FROM Users WHERE eid = '909'").get();
    const group = createGroup('Test Moderation Group', user1.id, [user1.id]);

    const dummyFile = path.join(process.env.FTU_UPLOADS_DIR, 'group-attachment.txt');
    fs.writeFileSync(dummyFile, 'sample');
    const groupMsg = saveGroupMessage(group.id, user1.id, 'Inappropriate message', {
      path: '/uploads/group-attachment.txt',
      name: 'group-attachment.txt',
      size: 6,
      mime: 'text/plain'
    });

    const result = deleteGroupMessage(groupMsg.id);
    assert.strictEqual(result.message_id, groupMsg.id);
    assert.strictEqual(
      db.prepare('SELECT is_deleted FROM Messages WHERE id = ?').get(groupMsg.id).is_deleted,
      1
    );

    const directMsg = saveDirectMessage(user1.id, user1.id, 'Private note');
    assert.throws(() => deleteGroupMessage(directMsg.id), /strictly confidential/);

    deleteGroup(group.id);
    assert.strictEqual(fs.existsSync(dummyFile), false, 'Group file should be removed from disk');
  });

  test('HTTP Endpoint: /uploads requires authentication (401 without session, 200 with session cookie)', async () => {
    const sampleFile = path.join(process.env.FTU_UPLOADS_DIR, 'secret.txt');
    fs.writeFileSync(sampleFile, 'confidential-data');

    const unauthRes = await fetch(`${baseUrl}/uploads/secret.txt`);
    assert.strictEqual(unauthRes.status, 401);

    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Kevin Thach', password: '909' })
    });
    assert.strictEqual(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie?.startsWith('ftu_session='));

    const authRes = await fetch(`${baseUrl}/uploads/secret.txt`, {
      headers: { Cookie: cookie }
    });
    assert.strictEqual(authRes.status, 200);
    assert.strictEqual(await authRes.text(), 'confidential-data');
  });

  test('HTTP Endpoint: GET /api/auth/roster and static index.html return 200', async () => {
    const rosterRes = await fetch(`${baseUrl}/api/auth/roster`);
    assert.strictEqual(rosterRes.status, 200);
    const data = await rosterRes.json();
    assert.strictEqual(Array.isArray(data) && data.length >= 48, true);

    const rootRes = await fetch(`${baseUrl}/`);
    assert.strictEqual(rootRes.status, 200);
  });

  test('HTTP Endpoint: Uploading a 0-byte file is strictly rejected with 400 Bad Request', async () => {
    const auth = authenticateUser('Kevin Thach', '909');
    const form = new FormData();
    form.append('file', new Blob([], { type: 'text/plain' }), 'empty.txt');

    const res = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${auth.token}` },
      body: form
    });
    assert.strictEqual(res.status, 400);
  });

  test('Rich HTML sanitization, multi-attachments, Saved Messages, and Unified Conversations API', async () => {
    const kevin = authenticateUser('Kevin Thach', '909');
    const quang = authenticateUser('Quang Dieu Dang', '1190');
    const outsider = authenticateUser('Terrance Tsai', '1891');

    // 1. Save message with dirty HTML + 2 attachments
    const richMsg = saveDirectMessage(quang.user.id, kevin.user.id, 'fallback', {
      content_html: '<p>Hello <strong>Kevin</strong><script>alert(1)</script></p><p>Line 2</p>',
      attachments: [
        { file_path: '/uploads/a.png', file_name: 'a.png', file_size: 120, file_mime: 'image/png' },
        { file_path: '/uploads/b.pdf', file_name: 'b.pdf', file_size: 512, file_mime: 'application/pdf' }
      ]
    });
    assert.strictEqual(richMsg.content_html.includes('<script'), false);
    assert.strictEqual(richMsg.content_html.includes('<strong>Kevin</strong>'), true);
    assert.strictEqual(richMsg.attachments.length, 2);

    // 2. Self-message is immediately marked read and appears as a normal direct thread
    const selfMsg = saveDirectMessage(kevin.user.id, kevin.user.id, 'My private note', {
      attachments: [{ file_path: '/uploads/note.txt', file_name: 'note.txt', file_size: 10, file_mime: 'text/plain' }]
    });
    assert.strictEqual(selfMsg.is_read, 1);

    // 3. Unified conversations list returns active threads (including self-chat as direct) + unread count for Quang
    const convRes = await fetch(`${baseUrl}/api/conversations`, {
      headers: { Authorization: `Bearer ${kevin.token}` }
    });
    assert.strictEqual(convRes.status, 200);
    const convData = await convRes.json();
    assert.strictEqual(convData.saved, undefined);
    const selfConv = convData.items.find((c) => c.type === 'direct' && c.id === kevin.user.id);
    assert.ok(selfConv);
    assert.strictEqual(selfConv.isSelf, true);
    assert.strictEqual(selfConv.unreadCount, 0);
    assert.strictEqual(selfConv.lastMessage.preview, 'My private note');

    const quangConv = convData.items.find((c) => c.type === 'direct' && c.id === quang.user.id);
    assert.ok(quangConv);
    assert.ok(quangConv.unreadCount >= 1);

    // 4. Mark direct conversation read clears unreadCount persistently
    const readRes = await fetch(`${baseUrl}/api/conversations/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${kevin.token}`
      },
      body: JSON.stringify({ type: 'direct', id: quang.user.id })
    });
    assert.strictEqual(readRes.status, 200);

    const convAfter = await (
      await fetch(`${baseUrl}/api/conversations`, {
        headers: { Authorization: `Bearer ${kevin.token}` }
      })
    ).json();
    const quangAfter = convAfter.items.find((c) => c.type === 'direct' && c.id === quang.user.id);
    assert.strictEqual(quangAfter.unreadCount, 0);

    // 5. Group unread tracking & 403 for non-member read
    const grp = createGroup('Unread Track Group', quang.user.id, [quang.user.id, kevin.user.id]);
    const dummy1 = path.join(process.env.FTU_UPLOADS_DIR, 'multi-1.txt');
    const dummy2 = path.join(process.env.FTU_UPLOADS_DIR, 'multi-2.txt');
    fs.writeFileSync(dummy1, '1');
    fs.writeFileSync(dummy2, '2');
    saveGroupMessage(grp.id, quang.user.id, 'Group update', {
      attachments: [
        { file_path: '/uploads/multi-1.txt', file_name: 'multi-1.txt', file_size: 1, file_mime: 'text/plain' },
        { file_path: '/uploads/multi-2.txt', file_name: 'multi-2.txt', file_size: 1, file_mime: 'text/plain' }
      ]
    });

    const outsiderRead = await fetch(`${baseUrl}/api/conversations/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${outsider.token}`
      },
      body: JSON.stringify({ type: 'group', id: grp.id })
    });
    assert.strictEqual(outsiderRead.status, 403);

    const kevinBeforeGrp = await (
      await fetch(`${baseUrl}/api/conversations`, {
        headers: { Authorization: `Bearer ${kevin.token}` }
      })
    ).json();
    const grpEntry = kevinBeforeGrp.items.find((c) => c.type === 'group' && c.id === grp.id);
    assert.strictEqual(grpEntry.unreadCount, 1);

    await fetch(`${baseUrl}/api/conversations/read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${kevin.token}`
      },
      body: JSON.stringify({ type: 'group', id: grp.id })
    });

    const kevinAfterGrp = await (
      await fetch(`${baseUrl}/api/conversations`, {
        headers: { Authorization: `Bearer ${kevin.token}` }
      })
    ).json();
    assert.strictEqual(
      kevinAfterGrp.items.find((c) => c.type === 'group' && c.id === grp.id).unreadCount,
      0
    );

    // 6. deleteGroup removes all multi-attachment files from disk
    deleteGroup(grp.id);
    assert.strictEqual(fs.existsSync(dummy1), false);
    assert.strictEqual(fs.existsSync(dummy2), false);
  });

  test('Conversations list returns active threads only and DELETE /api/messages/:id deletes direct & group messages with auth', async () => {
    const lucas = authenticateUser('Lucas Huang', '4043');
    const michael = authenticateUser('Michael Wen', '4359');
    const admin = authenticateUser('Super Administrator', 'Super123');

    // Lucas has never messaged anyone yet -> direct items empty
    const initialRes = await fetch(`${baseUrl}/api/conversations`, {
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(initialRes.status, 200);
    const initialData = await initialRes.json();
    assert.strictEqual(initialData.items.filter((c) => c.type === 'direct').length, 0);

    // Send a direct message with attachment to Michael
    const dmFile = path.join(process.env.FTU_UPLOADS_DIR, 'dm-del.txt');
    fs.writeFileSync(dmFile, 'hello');
    const dm = saveDirectMessage(lucas.user.id, michael.user.id, 'Delete me later', {
      attachments: [{ file_path: '/uploads/dm-del.txt', file_name: 'dm-del.txt', file_size: 5, file_mime: 'text/plain' }]
    });

    // Michael (recipient) and Admin CANNOT delete Lucas's direct message -> 403
    const recipientDel = await fetch(`${baseUrl}/api/messages/${dm.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${michael.token}` }
    });
    assert.strictEqual(recipientDel.status, 403);

    const adminDirectDel = await fetch(`${baseUrl}/api/messages/${dm.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${admin.token}` }
    });
    assert.strictEqual(adminDirectDel.status, 403);

    // Lucas (sender) CAN delete his own direct message -> 200 & file removed
    const senderDel = await fetch(`${baseUrl}/api/messages/${dm.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(senderDel.status, 200);
    assert.strictEqual(fs.existsSync(dmFile), false);
    assert.strictEqual(getDirectMessages(lucas.user.id, michael.user.id).some((m) => m.id === dm.id), false);

    // Group message deletion: sender can delete own message, Admin can delete any group message
    const grp = createGroup('Delete Test Group', lucas.user.id, [lucas.user.id, michael.user.id]);
    const gMsg1 = saveGroupMessage(grp.id, lucas.user.id, 'Lucas group msg');
    const gMsg2 = saveGroupMessage(grp.id, michael.user.id, 'Michael group msg');

    const ownGrpDel = await fetch(`${baseUrl}/api/messages/${gMsg1.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(ownGrpDel.status, 200);

    const otherGrpDel = await fetch(`${baseUrl}/api/messages/${gMsg2.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(otherGrpDel.status, 403);

    const adminGrpDel = await fetch(`${baseUrl}/api/messages/${gMsg2.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${admin.token}` }
    });
    assert.strictEqual(adminGrpDel.status, 200);
    assert.strictEqual(getGroupMessages(grp.id).length, 0);
  });

  test('PUT /api/groups/:id renames group for members/Admin and blocks non-members (403)', async () => {
    const lucas = authenticateUser('Lucas Huang', '4043');
    const outsider = authenticateUser('Terrance Tsai', '1891');
    const grp = createGroup('Original Group Name', lucas.user.id, [lucas.user.id]);

    // Blank name -> 400
    const badRes = await fetch(`${baseUrl}/api/groups/${grp.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${lucas.token}`
      },
      body: JSON.stringify({ name: '   ' })
    });
    assert.strictEqual(badRes.status, 400);

    // Non-member -> 403
    const forbiddenRes = await fetch(`${baseUrl}/api/groups/${grp.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${outsider.token}`
      },
      body: JSON.stringify({ name: 'Hijacked Name' })
    });
    assert.strictEqual(forbiddenRes.status, 403);

    // Member -> 200 and name updated
    const okRes = await fetch(`${baseUrl}/api/groups/${grp.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${lucas.token}`
      },
      body: JSON.stringify({ name: 'Swing Shift Ops' })
    });
    assert.strictEqual(okRes.status, 200);
    const updated = await okRes.json();
    assert.strictEqual(updated.name, 'Swing Shift Ops');
  });

  test('DELETE /api/conversations/:type/:id covers all standard scenarios (private, empty, self, group member, last member, admin, 400/403)', async () => {
    const lucas = authenticateUser('Lucas Huang', '4043');
    const michael = authenticateUser('Michael Wen', '4359');
    const outsider = authenticateUser('Terrance Tsai', '1891');
    const admin = authenticateUser('Super Administrator', 'Super123');

    // Scenario 1: Invalid type & non-numeric ID -> 400
    const badType = await fetch(`${baseUrl}/api/conversations/invalid/1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(badType.status, 400);

    const badId = await fetch(`${baseUrl}/api/conversations/direct/abc`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(badId.status, 400);

    // Scenario 2: Delete empty Private conversation (0 messages) -> 200
    const emptyDel = await fetch(`${baseUrl}/api/conversations/direct/${outsider.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(emptyDel.status, 200);

    // Scenario 3: Delete Private conversation with messages & files -> clears both participants' lists & disk
    const pFile = path.join(process.env.FTU_UPLOADS_DIR, 'priv-conv.txt');
    fs.writeFileSync(pFile, 'private');
    saveDirectMessage(lucas.user.id, michael.user.id, 'Private thread msg', {
      attachments: [{ file_path: '/uploads/priv-conv.txt', file_name: 'priv-conv.txt', file_size: 7, file_mime: 'text/plain' }]
    });

    const delDirect = await fetch(`${baseUrl}/api/conversations/direct/${michael.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(delDirect.status, 200);
    assert.strictEqual(fs.existsSync(pFile), false);
    assert.strictEqual(getDirectMessages(lucas.user.id, michael.user.id).length, 0);
    const lucasConvs = await (
      await fetch(`${baseUrl}/api/conversations`, { headers: { Authorization: `Bearer ${lucas.token}` } })
    ).json();
    assert.strictEqual(lucasConvs.items.some((c) => c.type === 'direct' && c.id === michael.user.id), false);

    // Scenario 4: Delete Self-chat (direct/:myId) -> clears self messages & disappears from list
    saveDirectMessage(lucas.user.id, lucas.user.id, 'Self note to delete');
    const delSelf = await fetch(`${baseUrl}/api/conversations/direct/${lucas.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(delSelf.status, 200);
    assert.strictEqual(getDirectMessages(lucas.user.id, lucas.user.id).length, 0);

    // Scenario 5: Group conversation — non-member gets 403; member leaves & disappears from their list; last member removes group
    const grp = createGroup('User Delete Group', lucas.user.id, [lucas.user.id, michael.user.id]);
    const gFile = path.join(process.env.FTU_UPLOADS_DIR, 'grp-last.txt');
    fs.writeFileSync(gFile, 'last');
    saveGroupMessage(grp.id, michael.user.id, 'Last member file', {
      attachments: [{ file_path: '/uploads/grp-last.txt', file_name: 'grp-last.txt', file_size: 4, file_mime: 'text/plain' }]
    });

    const outsiderDel = await fetch(`${baseUrl}/api/conversations/group/${grp.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${outsider.token}` }
    });
    assert.strictEqual(outsiderDel.status, 403);

    const lucasDel = await fetch(`${baseUrl}/api/conversations/group/${grp.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lucas.token}` }
    });
    assert.strictEqual(lucasDel.status, 200);
    assert.strictEqual(getUserGroups(lucas.user.id, 'User').some((g) => g.id === grp.id), false);
    assert.strictEqual(getUserGroups(michael.user.id, 'User').some((g) => g.id === grp.id), true);

    const michaelDel = await fetch(`${baseUrl}/api/conversations/group/${grp.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${michael.token}` }
    });
    assert.strictEqual(michaelDel.status, 200);
    assert.strictEqual(fs.existsSync(gFile), false);
    assert.strictEqual(getUserGroups(michael.user.id, 'User').some((g) => g.id === grp.id), false);

    // Scenario 6: Admin deletes a multi-member group -> permanently deleted for everyone
    const adminGrp = createGroup('Admin Delete Group', lucas.user.id, [lucas.user.id, michael.user.id]);
    const adminDel = await fetch(`${baseUrl}/api/conversations/group/${adminGrp.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${admin.token}` }
    });
    assert.strictEqual(adminDel.status, 200);
    assert.strictEqual(getUserGroups(lucas.user.id, 'User').some((g) => g.id === adminGrp.id), false);
    assert.strictEqual(getUserGroups(michael.user.id, 'User').some((g) => g.id === adminGrp.id), false);
  });
});
