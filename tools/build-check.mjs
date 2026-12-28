import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const files = ['app.js', 'i18n.js', 'locales/editor.js', 'rule-worker.js', 'redaction-core.mjs'];
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, `${file}: ${result.stderr || result.stdout}`);
}

const html = await readFile('app.html', 'utf8');
const app = await readFile('app.js', 'utf8');
const packageFile = JSON.parse(await readFile('package.json', 'utf8'));
const localeSource = await readFile('locales/editor.js', 'utf8');
const catalog = localeSource.match(/export const editorMessages = `([\s\S]*?)`\.slice/);
assert.ok(catalog, 'Translation catalog template is missing');
const rows = catalog[1].split('\n').filter(Boolean);
for (const [index, row] of rows.entries()) {
  assert.equal(row.split('|').length, 8, `Translation row ${index + 1} must have eight language columns`);
}
assert.equal(packageFile.version, '0.3.0', 'Package version must match the v0.3.0 release');
assert.match(html, /<script type="module" src="app\.js"><\/script>/, 'Editor module entry point is missing');
assert.match(app, /from '\.\/redaction-core\.mjs'/, 'Redaction core module is not connected to the editor');
console.log(`Build checks passed (${files.length} JavaScript files, ${rows.length} translation rows).`);
