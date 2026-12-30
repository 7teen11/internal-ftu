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
});
