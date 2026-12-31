import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterRosterSuggestions, resolveExactEmployee } from './rosterSearch.js';

const SAMPLE_ROSTER = [
  { id: 1, name: 'Super Administrator', shift: 'Admin', role: 'Admin' },
  { id: 2, name: 'Chihung Nguyen', shift: 'Morning', role: 'User' },
  { id: 3, name: 'Kevin Thach', shift: 'Morning', role: 'User' },
  { id: 4, name: 'Quang Dieu Dang', shift: 'Morning', role: 'User' },
  { id: 5, name: 'Lucas Huang', shift: 'Swing', role: 'User' },
  { id: 6, name: 'Michael Wen', shift: 'Swing', role: 'User' },
  { id: 7, name: 'Allen Myles', shift: 'Morning', role: 'User' },
  { id: 8, name: 'Aung Myint Thein', shift: 'Morning', role: 'User' },
  { id: 9, name: 'Aung Phone Kyaw', shift: 'Morning', role: 'User' }
];

describe('filterRosterSuggestions', () => {
  it('returns empty array when query is empty or whitespace so all accounts are never exposed', () => {
    assert.deepEqual(filterRosterSuggestions(SAMPLE_ROSTER, ''), []);
    assert.deepEqual(filterRosterSuggestions(SAMPLE_ROSTER, '   '), []);
  });

  it('matches employees by partial name case-insensitively', () => {
    const matches = filterRosterSuggestions(SAMPLE_ROSTER, 'nguyen');
    assert.equal(matches.length, 1);
    assert.equal(matches[0].name, 'Chihung Nguyen');
  });

  it('matches employees by shift and caps results at the limit (default 6)', () => {
    const matches = filterRosterSuggestions(SAMPLE_ROSTER, 'morning');
    assert.equal(matches.length, 6);
  });

  it('respects a custom limit', () => {
    const matches = filterRosterSuggestions(SAMPLE_ROSTER, 'aung', 1);
    assert.equal(matches.length, 1);
  });
});

describe('resolveExactEmployee', () => {
  it('resolves an employee when query matches full name case-insensitively with extra spaces', () => {
    const emp = resolveExactEmployee(SAMPLE_ROSTER, '  chihung nguyen  ');
    assert.equal(emp?.id, 2);
  });

  it('returns null for partial or unknown names', () => {
    assert.equal(resolveExactEmployee(SAMPLE_ROSTER, 'chihung'), null);
    assert.equal(resolveExactEmployee(SAMPLE_ROSTER, ''), null);
  });
});
