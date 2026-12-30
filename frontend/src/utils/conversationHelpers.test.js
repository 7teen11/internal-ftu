import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterConversations, formatConversationTime, matchesSavedConversation } from './conversationHelpers.js';

const ITEMS = [
  {
    key: 'direct:2',
    type: 'direct',
    id: 2,
    name: 'Kevin Thach',
    eid: '909',
    shift: 'Morning',
    lastMessage: { preview: 'Shift handover complete' }
  },
  {
    key: 'group:10',
    type: 'group',
    id: 10,
    name: 'Morning Shift Ops',
    lastMessage: { preview: 'Uploaded checklist.pdf' }
  },
  {
    key: 'direct:3',
    type: 'direct',
    id: 3,
    name: 'Lucas Huang',
    eid: '4043',
    shift: 'Swing',
    lastMessage: null
  }
];

describe('filterConversations', () => {
  it('filters by conversation type (all, direct, group)', () => {
    assert.equal(filterConversations(ITEMS, { filterType: 'all', query: '' }).length, 3);
    assert.equal(filterConversations(ITEMS, { filterType: 'direct', query: '' }).length, 2);
    assert.equal(filterConversations(ITEMS, { filterType: 'group', query: '' }).length, 1);
  });

  it('matches by name, eid, or last message preview case-insensitively', () => {
    assert.equal(filterConversations(ITEMS, { filterType: 'all', query: '909' })[0].id, 2);
    assert.equal(filterConversations(ITEMS, { filterType: 'all', query: 'checklist' })[0].id, 10);
    assert.equal(filterConversations(ITEMS, { filterType: 'direct', query: 'lucas' })[0].id, 3);
  });
});

describe('formatConversationTime', () => {
  it('returns empty string for missing or invalid dates and formats valid timestamps', () => {
    assert.equal(formatConversationTime(null), '');
    assert.equal(formatConversationTime('not-a-date'), '');
    const nowIso = new Date().toISOString();
    assert.ok(formatConversationTime(nowIso).length > 0);
  });
});

describe('matchesSavedConversation', () => {
  const saved = {
    key: 'saved:2',
    type: 'saved',
    id: 2,
    name: 'Saved Messages',
    ownerName: 'Kevin Thach',
    eid: '909',
    shift: 'Morning',
    lastMessage: { preview: 'Shift checklist' }
  };

  it('matches the logged-in user by their own name, EID, or saved keyword', () => {
    assert.equal(matchesSavedConversation(saved, ''), true);
    assert.equal(matchesSavedConversation(saved, 'kevin'), true);
    assert.equal(matchesSavedConversation(saved, '909'), true);
    assert.equal(matchesSavedConversation(saved, 'saved'), true);
    assert.equal(matchesSavedConversation(saved, 'checklist'), true);
    assert.equal(matchesSavedConversation(saved, 'someone-else'), false);
  });
});
