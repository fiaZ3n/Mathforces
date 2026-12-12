import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../../public/app.js', import.meta.url), 'utf8');
const css = await readFile(new URL('../../public/styles.css', import.meta.url), 'utf8');
const contests = await readFile(new URL('../src/routes/contests.js', import.meta.url), 'utf8');
const olympiad = await readFile(new URL('../src/routes/olympiad.js', import.meta.url), 'utf8');

test('workspace shell remains mounted while route content changes', () => {
  assert.match(app, /id="workspace-page"/);
  assert.match(app, /if\(!\$\('#workspace-page'\)\)\{app\.innerHTML=workspaceLayout/);
  assert.match(app, /pageNode\.innerHTML=`<div class="page-view">/);
  assert.doesNotMatch(app, /app\.innerHTML='<div class="loading-screen"/);
});

test('sidebar has hidden scrollbars and a persisted desktop collapse control', () => {
  assert.match(css, /scrollbar-width:none/);
  assert.match(css, /\.sidebar-scroll::\-webkit-scrollbar[\s\S]*?display:none/);
  assert.match(app, /mf-sidebar-collapsed/);
  assert.match(app, /data-action="toggle-sidebar"/);
  assert.match(app, /sidebar-collapsed/);
});

test('active navigation has an exact dashboard match instead of matching every app route', () => {
  assert.match(app, /base==='\/app'\) active=path==='\/app'/);
  assert.match(app, /a\.classList\.toggle\('active',active\)/);
  assert.match(app, /params\.get\('status'\)!=='solve_later'/);
});

test('Olympiad collections expose previous and next page controls', () => {
  assert.match(app, /archivePager\('mathnet',pageNum,Boolean\(d\.hasMore\),query\)/);
  assert.match(app, /archivePager\('numina',pageNum,Boolean\(d\.hasMore\)\)/);
  assert.match(app, /data-action="archive-page"/);
  assert.match(olympiad, /const length = 20;/);
});

test('signed-in members can host contests through a protected, rate-limited API', () => {
  assert.match(app, /id="host-contest-form"/);
  assert.match(app, /api\('\/contests',\{method:'POST',body:payload\}\)/);
  assert.match(contests, /router\.post\('\/', hostContestLimit, protect, contestUpload, asyncHandler/);
  assert.match(contests, /between 1 and 30 problems/);
  assert.match(contests, /must be in the future/);
});

test('member and admin contest forms share the same multi-problem submit flow', () => {
  assert.match(app, /\$\('#host-contest-form'\),\$\('#admin-contest-form'\)/);
  assert.match(app, /contestForms\.forEach\(contestForm=>contestForm\.addEventListener\('submit'/);
  assert.match(app, /function contestPayload\(form\)/);
  assert.match(app, /function validateContestFiles\(files\)/);
  assert.match(app, /Write the question here, or attach a PDF\/image below/);
  assert.match(app, /function updateAttachmentSummary\(input\)/);
  assert.match(app, /\$\$\('\.contest-problem',form\)/);
});

test('unverified members are shown the email-verification requirement before hosting', () => {
  assert.match(app, /state\.user\?\.emailVerified===false/);
  assert.match(app, /Verify your email to host a contest/);
});


test('contest and participant uploads have server-side size and count guards', async () => {
  const upload = await readFile(new URL('../src/middleware/upload.js', import.meta.url), 'utf8');
  assert.match(upload, /content-length/);
  assert.match(upload, /52 \* 1024 \* 1024/);
  assert.match(upload, /fileSize: maxFileMb \* 1024 \* 1024/);
  assert.match(upload, /files: 12/);
  assert.match(contests, /48 \* 1024 \* 1024/);
});
