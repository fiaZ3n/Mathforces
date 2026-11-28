import test from 'node:test';
import assert from 'node:assert/strict';
import { submissionWindowStatus } from '../src/utils/deadline.js';

test('submission window is open at start and closes exactly at the deadline', () => {
  const startAt = new Date('2026-11-26T10:00:00.000Z');
  assert.equal(submissionWindowStatus({ startAt, durationMinutes: 60, now: new Date('2026-11-26T09:59:59.999Z') }), 'not_started');
  assert.equal(submissionWindowStatus({ startAt, durationMinutes: 60, now: startAt }), 'open');
  assert.equal(submissionWindowStatus({ startAt, durationMinutes: 60, now: new Date('2026-11-26T10:59:59.999Z') }), 'open');
  assert.equal(submissionWindowStatus({ startAt, durationMinutes: 60, now: new Date('2026-11-26T11:00:00.000Z') }), 'closed');
});

test('invalid schedules are rejected', () => {
  assert.equal(submissionWindowStatus({ startAt: 'not-a-date', durationMinutes: 60 }), 'invalid');
  assert.equal(submissionWindowStatus({ startAt: new Date(), durationMinutes: Number.NaN }), 'invalid');
});
