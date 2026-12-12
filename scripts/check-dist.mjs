import {
  copyFileSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import assert from 'node:assert/strict';
// Vite copies all of public/. Keep installed SDK guidance local.
for (const area of ['scenes', 'ui'])
  rmSync('dist/' + area + '/AGENTS.md', { force: true });
for (const font of ['exo-2', 'space-grotesk'])
  copyFileSync(
    'node_modules/@fontsource/' + font + '/LICENSE',
    'dist/' + font + '-license.txt',
  );
copyFileSync('node_modules/@iwsdk/core/LICENSE', 'dist/iwsdk-license.txt');
copyFileSync('licenses/Yoga-MIT.txt', 'dist/yoga-license.txt');
copyFileSync('LICENSE', 'dist/LICENSE');
for (const path of [
  'index.html',
  'LICENSE',
  'THIRD_PARTY_LICENSES.md',
  'portal.svg',
  'models/danger-mine.glb',
  'models/glove.glb',
  'ui/board.uikitml',
  'scenes/main.iwsdk.scene.json',
])
  assert.ok(statSync('dist/' + path).size > 0);
for (const file of readdirSync('dist', { recursive: true })) {
  assert.doesNotMatch(
    file,
    /AGENTS\.md|\.map$|(?:^|[/\\])\.iwsdk(?:[/\\]|$)|evidence|source-assets|preview\.jpg|\.pem$/i,
  );
  if (!/\.(?:js|html)$/.test(file)) continue;
  const code = readFileSync('dist/' + file, 'utf8');
  assert.ok(
    !/__iwer_mcp|PunchDebug|iwer-dev-ui|xr_accept_session|xr_set_transform|virtual:iwsdk-dev-runtime/.test(
      code,
    ),
    'Dev code in ' + file,
  );
}
console.log('Production assets and development exclusions verified.');
