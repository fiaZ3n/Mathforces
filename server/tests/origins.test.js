import test from 'node:test';
import assert from 'node:assert/strict';
import { getAllowedClientOrigins } from '../src/config/origins.js';

test('getAllowedClientOrigins defaults to the local Vite origin', () => {
  const previous = process.env.CLIENT_URL;
  delete process.env.CLIENT_URL;
  assert.deepEqual(getAllowedClientOrigins(), ['http://localhost:5173']);
  if (previous === undefined) delete process.env.CLIENT_URL;
  else process.env.CLIENT_URL = previous;
});

test('getAllowedClientOrigins trims and normalizes comma-separated origins', () => {
  const previous = process.env.CLIENT_URL;
  process.env.CLIENT_URL = ' http://localhost:5173/ , https://mathforces.example.com/path ';
  assert.deepEqual(getAllowedClientOrigins(), ['http://localhost:5173', 'https://mathforces.example.com']);
  if (previous === undefined) delete process.env.CLIENT_URL;
  else process.env.CLIENT_URL = previous;
});
