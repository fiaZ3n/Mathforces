import test from 'node:test';
import assert from 'node:assert/strict';
import { isProfileComplete } from '../src/utils/profile.js';

const completeUser = {
  name: 'Afia Example',
  username: 'afia_example',
  institution: 'Example University',
  phone: '+8801700000000',
  department: 'Computer Science',
  gender: 'Prefer not to say',
  profileCompleted: true,
};

test('profile is complete when every required field is present', () => {
  assert.equal(isProfileComplete(completeUser), true);
});

test('a stale profileCompleted flag cannot bypass missing department', () => {
  assert.equal(isProfileComplete({ ...completeUser, department: '', profileCompleted: true }), false);
});

test('a stale profileCompleted flag cannot bypass a missing institution', () => {
  assert.equal(isProfileComplete({ ...completeUser, institution: '', profileCompleted: true }), false);
});

test('a missing phone number requires profile completion', () => {
  assert.equal(isProfileComplete({ ...completeUser, phone: '' }), false);
});

test('an unknown gender value is rejected', () => {
  assert.equal(isProfileComplete({ ...completeUser, gender: 'Not a valid value' }), false);
});
