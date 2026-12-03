import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const files = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (full.endsWith('.js')) files.push(full);
  }
}
await walk('server/src');
await walk('public');
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) { process.stderr.write(result.stderr); process.exit(result.status || 1); }
}
const html = await readFile('public/index.html', 'utf8');
for (const required of ['id="app"', '/app.js', '/styles.css']) if (!html.includes(required)) throw new Error(`Frontend check failed: missing ${required}`);
console.log(`Syntax and frontend checks passed (${files.length} JavaScript files inspected).`);
