// Exercise the public imports without access to the checkout's source or dependencies.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const example = readFileSync('README.md', 'utf8').match(/^~~~ts\r?\n([\s\S]+?)^~~~/m);
assert.ok(example, 'Expected a TypeScript example in README.md');

const root = mkdtempSync(join(tmpdir(), 'forma-consumer-'));
try {
  const npm = process.env.npm_execpath;
  const archive = execFileSync(process.execPath, [npm, 'pack', '--silent', '--pack-destination', root], {
    encoding: 'utf8',
  }).trim();
  writeFileSync(join(root, 'package.json'), '{"private":true,"type":"module"}');
  execFileSync(process.execPath, [
    npm, 'install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', './' + archive,
  ], { cwd: root, stdio: 'inherit' });

  const input = join(root, 'example.ts');
  writeFileSync(input, example[1]);
  const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'));
  execFileSync(process.execPath, [
    tsc, '--noEmit', '--strict', '--target', 'ES2022', '--module', 'NodeNext', input,
  ], { cwd: root, stdio: 'inherit' });

  const { output } = await build({
    root,
    configFile: false,
    build: { write: false, assetsInlineLimit: 0, rollupOptions: { input } },
  });
  assert.ok(output.some((file) => file.fileName.endsWith('.css')), 'Missing stylesheet');
  assert.equal(output.filter((file) => file.fileName.endsWith('.otf')).length, 6, 'Missing fonts');
} finally {
  rmSync(root, { recursive: true, force: true });
}
