import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('vanilla frontend entry files are present and connected', async () => {
  const [html, js, css] = await Promise.all([
    readFile(new URL('../../public/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../public/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../../public/styles.css', import.meta.url), 'utf8'),
  ]);
  assert.match(html, /id="app"/);
  assert.match(html, /src="\/app\.js"/);
  assert.match(html, /href="\/styles\.css"/);
  assert.match(js, /fetch\('\/api'/);
  assert.ok(css.length > 1000);
});

test('frontend contains no framework runtime or bundler imports', async () => {
  const [html, js, css] = await Promise.all([
    readFile(new URL('../../public/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../public/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../../public/styles.css', import.meta.url), 'utf8'),
  ]);
  const source = `${html}\n${js}\n${css}`;
  assert.doesNotMatch(source, /import\.meta\.env|from\s+['"](?:react|vite|rollup)|type="module"\s+src=/i);
});

test('native UI includes the previously missing account and admin workflows', async () => {
  const js = await readFile(new URL('../../public/app.js', import.meta.url), 'utf8');
  const admin = await readFile(new URL('../src/routes/admin.js', import.meta.url), 'utf8');
  const questions = await readFile(new URL('../src/routes/questions.js', import.meta.url), 'utf8');
  for (const feature of ['completeProfile', 'verifyRequired', 'settings-profile-form', 'email-change-form', 'google-signin', 'admin-question-form', 'admin-tag-form', 'audit-logs', 'submissionDetail', 'heatmap-grid']) {
    assert.ok(js.includes(feature), `Expected frontend workflow: ${feature}`);
  }
  for (const endpoint of ["'/questions'", "'/tags'", "'/tag-requests/:id/review'", "'/audit-logs'", "'/users/:id/role'"]) {
    assert.ok(admin.includes(endpoint), `Expected admin endpoint: ${endpoint}`);
  }
  assert.match(questions, /taxonomy\/tag-requests/);
});


test('SEO metadata includes canonical, social previews, robots directives and homepage JSON-LD', async () => {
  const { buildSeoHead } = await import('../src/seo/metadata.js');
  process.env.SITE_URL = 'https://mathforces.example';
  const home = buildSeoHead('/');
  assert.match(home, /rel="canonical" href="https:\/\/mathforces\.example\/"/);
  assert.match(home, /property="og:image"/);
  assert.match(home, /name="twitter:card" content="summary_large_image"/);
  assert.match(home, /application\/ld\+json/);
  const privatePage = buildSeoHead('/app/admin');
  assert.match(privatePage, /noindex,nofollow/);
  assert.match(privatePage, /Mathforces Workspace/);
  delete process.env.SITE_URL;
});

test('SEO routes and crawlable homepage fallback are wired into Express HTML', async () => {
  const [server, html, routes, contestRoutes, browser] = await Promise.all([
    readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../../public/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../src/seo/routes.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/routes/contests.js', import.meta.url), 'utf8'),
    readFile(new URL('../../public/app.js', import.meta.url), 'utf8'),
  ]);
  assert.match(server, /seoRoutes/);
  assert.match(server, /buildSeoHead\(req\.path, seoOverrides\)/);
  assert.match(html, /<!-- SEO_HEAD -->/);
  assert.match(html, /Mathematics is/);
  assert.match(routes, /sitemap\.xml/);
  assert.match(routes, /robots\.txt/);
  assert.match(contestRoutes, /router\.get\('\/public\/:id'/);
  assert.match(browser, /api\('\/contests\/public\/'\s*\+\s*cid\)/);
});


test('password recovery, revocable sessions, and account lifecycle controls are wired', async () => {
  const auth = await readFile(new URL('../src/routes/auth.js', import.meta.url), 'utf8');
  const user = await readFile(new URL('../src/models/User.js', import.meta.url), 'utf8');
  const middleware = await readFile(new URL('../src/middleware/auth.js', import.meta.url), 'utf8');
  assert.match(auth, /request-password-reset/);
  assert.match(auth, /reset-password/);
  assert.match(auth, /createHash\('sha256'\)/);
  assert.match(user, /passwordResetExpiresAt/);
  assert.match(middleware, /tokenVersion/);
  assert.match(middleware, /accountStatus/);
});

test('admin taxonomy, scoped permissions, suspension, and multi-problem contest APIs exist', async () => {
  const admin = await readFile(new URL('../src/routes/admin.js', import.meta.url), 'utf8');
  const auth = await readFile(new URL('../src/middleware/auth.js', import.meta.url), 'utf8');
  assert.match(admin, /tags\/:id\/rename/);
  assert.match(admin, /tags\/:id\/merge/);
  assert.match(admin, /users\/:id\/permissions/);
  assert.match(admin, /users\/:id\/status/);
  assert.match(admin, /Array\.isArray\(questions\)/);
  assert.match(auth, /questions\.manage/);
});

test('public problem pages are crawlable and included in the sitemap', async () => {
  const metadata = await readFile(new URL('../src/seo/metadata.js', import.meta.url), 'utf8');
  const sitemap = await readFile(new URL('../src/seo/routes.js', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(metadata, /app\/questions/);
  assert.match(sitemap, /Question\.find/);
  assert.match(app, /LearningResource/);
});

test('login and registration fields are enclosed in the form consumed by the submit handler', async () => {
  const frontend = await readFile(new URL('../../public/app.js', import.meta.url), 'utf8');
  assert.match(frontend, /<form id=\"auth-form\">/);
  assert.match(frontend, /const auth=\$\('#auth-form'\)/);
  assert.match(frontend, /forgot-password-form/);
  assert.match(frontend, /reset-password-form/);
});


test('space-themed responsive UI includes the shared workspace, analytics and contribution hub', async () => {
  const [html, js, css] = await Promise.all([
    readFile(new URL('../../public/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../public/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../../public/styles.css', import.meta.url), 'utf8'),
  ]);
  assert.match(html, /Mathforces/);
  for (const feature of ['workspaceLayout', 'workspace-sidebar', 'global-search', 'analytics()', 'contribution-history', 'contribution-form', 'toggle-sidebar']) {
    assert.ok(js.includes(feature), `Expected UI feature: ${feature}`);
  }
  for (const selector of ['.landing-hero', '.auth-visual', '.workspace-sidebar', '.workspace-topbar', '.analytics-grid', '.contribute-content-grid', '@media(max-width:900px)']) {
    assert.ok(css.includes(selector), `Expected responsive styling: ${selector}`);
  }
  assert.doesNotMatch(css, /box-shadow/i);
  assert.doesNotMatch(css, /mathforces-grid-background/);
});

test('contest hosts can attach problem PDFs and images, and participants can attach files per problem', async () => {
  const [frontend, contests, files, question, submission, storage, attachmentHelper] = await Promise.all([
    readFile(new URL('../../public/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/routes/contests.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/routes/files.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/models/Question.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/models/Submission.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/utils/localFiles.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/utils/contestAttachments.js', import.meta.url), 'utf8'),
  ]);
  assert.match(frontend, /name="problemAttachments"/);
  assert.match(frontend, /questionAttachmentCounts/);
  assert.match(frontend, /data-question-id/);
  assert.match(frontend, /write your answer, attach a PDF\/image, or combine both/i);
  assert.match(contests, /contestUpload/);
  assert.match(contests, /storeContestAttachment/);
  assert.match(contests, /attachmentMap/);
  assert.match(question, /storageKey: String/);
  assert.match(submission, /question: \{ type: mongoose\.Schema\.Types\.ObjectId, ref: 'Question'/);
  assert.match(storage, /storeLocalImage/);
  assert.match(attachmentHelper, /catch \(cloudError\)/);
  assert.match(attachmentHelper, /storeLocalImage\(file/);
  assert.match(files, /contest-questions/);
  assert.match(files, /resolveStoredImage/);
});

test('PDF attachments are stored locally while images use Cloudinary with local fallback', async () => {
  const helper = await readFile(new URL('../src/utils/contestAttachments.js', import.meta.url), 'utf8');
  const storage = await readFile(new URL('../src/utils/localFiles.js', import.meta.url), 'utf8');
  assert.match(helper, /detected\.format === 'pdf'\) return storePdf/);
  assert.match(helper, /uploadBuffer/);
  assert.match(helper, /storeLocalImage/);
  assert.match(storage, /PDF_STORAGE_DIR/);
  assert.match(storage, /UPLOAD_STORAGE_DIR/);
});


test('admin contest review displays participant PDF and image attachments per problem', async () => {
  const [frontend, admin, files, app] = await Promise.all([
    readFile(new URL('../../public/app.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/routes/admin.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/routes/files.js', import.meta.url), 'utf8'),
    readFile(new URL('../src/app.js', import.meta.url), 'utf8'),
  ]);
  assert.match(frontend, /adminSubmissionAttachments\(sub,id\(a\.question\)\)/);
  assert.match(frontend, /Uploaded answer attachments/);
  assert.match(frontend, /admin-submission-pdf-preview/);
  assert.match(frontend, /admin-submission-image-link/);
  assert.match(frontend, /api\/files\/submissions/);
  assert.match(admin, /populate\('attachments\.question', 'title points'\)/);
  assert.match(files, /canReviewSubmissions\(req\.user\)/);
  assert.match(app, /frameSrc: \[\"'self'\", 'https:\/\/accounts\.google\.com'\]/);
});
