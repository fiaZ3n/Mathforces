import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(new URL(file, import.meta.url), 'utf8');

test('contest participants receive answer fields for attachment-only questions once registered', async () => {
  const [frontend, routes] = await Promise.all([
    read('../../public/app.js'),
    read('../src/routes/contests.js'),
  ]);
  assert.match(frontend, /const canSubmit = Boolean\(c\.canSubmit \?\?/);
  assert.match(frontend, /data-question-card="\$\{id\(q\)\}"/);
  assert.match(frontend, /name="attachments" data-question-id=/);
  assert.match(frontend, /Write your answer, upload a PDF\/image, or combine both/);
  assert.match(frontend, /const questionIds=\$\$\('\[data-question-card\]',cs\)/);
  assert.match(routes, /safeContest\.isRegistered = isParticipant/);
  assert.match(routes, /safeContest\.canSubmit = Boolean\(!isHost && isParticipant/);
  assert.match(routes, /Keep an answer row for every contest problem, including file-only answers/);
  assert.match(routes, /Write an answer or attach a photo\/PDF before submitting/);
});

test('contest creator, reviewer and registered participant roles are distinct', async () => {
  const [frontend, routes, files] = await Promise.all([
    read('../../public/app.js'),
    read('../src/routes/contests.js'),
    read('../src/routes/files.js'),
  ]);
  assert.match(frontend, /const isHost = Boolean\(c\.isHost \|\| id\(c\.createdBy\) === id\(state\.user\)\)/);
  assert.match(frontend, /else if \(!isHost && isRegistered && c\.status === 'live'\)/);
  assert.match(routes, /function isContestManager\(user, contest\)/);
  assert.match(routes, /safeContest\.canReview = Boolean\(canReview\)/);
  assert.match(routes, /Only this contest host or an administrator can grade submissions/);
  assert.match(files, /const isHost = doc\?\.contest && sameId\(doc\.contest\.createdBy, req\.user\._id\)/);
  assert.match(files, /user\?\.permissions\?\.includes\('contests\.manage'\)/);
});

test('contest hosts can review and grade, and admins can cancel or delete contests', async () => {
  const [routes, admin, frontend] = await Promise.all([
    read('../src/routes/contests.js'),
    read('../src/routes/admin.js'),
    read('../../public/app.js'),
  ]);
  assert.match(routes, /router\.get\('\/:id\/review', protect/);
  assert.match(routes, /router\.patch\('\/:id\/review\/:submissionId', protect/);
  assert.match(routes, /isContestManager\(req\.user, contest\)/);
  assert.match(admin, /router\.post\('\/contests\/:id\/cancel'/);
  assert.match(admin, /router\.delete\('\/contests\/:id'/);
  assert.match(frontend, /data-action="cancel-contest"/);
  assert.match(frontend, /data-action="delete-contest"/);
  assert.match(frontend, /host-grade-form/);
});

test('ended contest archive includes result state and supports optional official solutions', async () => {
  const [contestRoutes, model, frontend, files] = await Promise.all([
    read('../src/routes/contests.js'),
    read('../src/models/Contest.js'),
    read('../../public/app.js'),
    read('../src/routes/files.js'),
  ]);
  assert.match(contestRoutes, /router\.get\('\/archive'/);
  assert.match(contestRoutes, /hasOfficialSolution: Boolean\(contest\.solutionPublishedAt\)/);
  assert.match(contestRoutes, /const \{ participants = \[\], officialSolutionAttachments, officialSolutionText, solutionPublishedBy, \.\.\.publicContest \} = contest/);
  assert.match(contestRoutes, /contest\.resultsStatus = 'published'/);
  assert.match(contestRoutes, /officialSolutionText/);
  assert.match(model, /officialSolutionAttachments/);
  assert.match(frontend, /async function contestArchive\(\)/);
  assert.match(frontend, /Ranks & results/);
  assert.match(frontend, /Publish official solution/);
  assert.match(files, /router\.get\('\/contest-solutions\/:contestId\/:index'/);
  assert.match(files, /contest\.status !== 'ended' \|\| !contest\.solutionPublishedAt/);
});

test('results can be published without requiring an admin or host official solution', async () => {
  const routes = await read('../src/routes/contests.js');
  const publishBlock = routes.slice(routes.indexOf('async function publishContestResults'), routes.indexOf("router.post('/',"));
  assert.match(publishBlock, /contest\.resultsStatus = 'published'/);
  assert.doesNotMatch(publishBlock, /solutionPublishedAt|officialSolutionText/);
  assert.match(publishBlock, /ungradedCount > 0/);
});

test('archive automatically promotes elapsed scheduled contests to ended', async () => {
  const routes = await read('../src/routes/contests.js');
  assert.match(routes, /async function syncContestState\(contest\)/);
  assert.match(routes, /endsAt <= now/);
  assert.match(routes, /contest\.status = 'ended'/);
  assert.match(routes, /router\.get\('\/archive'/);
  assert.match(routes, /Contest\.updateMany\(/);
});


test('registered participants can refresh a locked workspace after the contest starts', async () => {
  const frontend = await read('../../public/app.js');
  assert.match(frontend, /data-action=\"refresh-contest-workspace\"/);
  assert.match(frontend, /action==='refresh-contest-workspace'\)\{render\(\);return;\}/);
  assert.match(frontend, /You are registered\. The questions and answer form will unlock when the contest starts/);
});

test('updating an official solution text keeps previously uploaded solution attachments', async () => {
  const routes = await read('../src/routes/contests.js');
  const solutionBlock = routes.slice(routes.indexOf("router.put('/:id/solution'"), routes.indexOf("router.get('/:id/my-submission'"));
  assert.match(solutionBlock, /const previousFiles = \(contest\.officialSolutionAttachments \|\| \[\]\)/);
  assert.match(solutionBlock, /contest\.officialSolutionAttachments = \[\.\.\.previousFiles, \.\.\.nextFiles\]/);
  assert.match(solutionBlock, /previousFiles\.length \+ index/);
  assert.doesNotMatch(solutionBlock, /cleanupContestAttachments\(previousFiles\)/);
});
