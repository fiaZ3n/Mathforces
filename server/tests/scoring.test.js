import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeFor, contestPoints } from '../src/utils/scoring.js';

test('contest points use marks and rank, capped at 1,000', () => {
  assert.equal(contestPoints({ score: 100, maxMarks: 100, rank: 1 }), 1000);
  assert.equal(contestPoints({ score: 50, maxMarks: 100, rank: 2 }), 590);
  assert.equal(contestPoints({ score: 0, maxMarks: 100, rank: 1 }), 0);
});

test('badge thresholds are deterministic', () => {
  assert.equal(badgeFor(0), 'Rookie');
  assert.equal(badgeFor(100), 'Newbie');
  assert.equal(badgeFor(500), 'Rising');
  assert.equal(badgeFor(1200), 'Elite');
  assert.equal(badgeFor(2500), 'Epic');
});
