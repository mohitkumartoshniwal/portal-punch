import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { copyFileSync, mkdirSync } from 'node:fs';
const cli = spawn(
  process.execPath,
  ['node_modules/@iwsdk/cli/bin/iwsdk.js', 'mcp', 'stdio'],
  { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true },
);
const waiting = new Map();
let id = 0;
createInterface({ input: cli.stdout }).on('line', (line) => {
  if (!line.startsWith('{')) return;
  const packet = JSON.parse(line);
  waiting.get(packet.id)?.(packet);
  waiting.delete(packet.id);
});
const rpc = (method, params) =>
  new Promise((resolve) => {
    waiting.set(++id, resolve);
    cli.stdin.write(
      JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n',
    );
  });
await rpc('initialize', {
  protocolVersion: '2025-03-26',
  capabilities: {},
  clientInfo: { name: 'punch-tests', version: '1' },
});
cli.stdin.write(
  JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) +
    '\n',
);
export async function call(name, args = {}) {
  const { result, error } = await rpc('tools/call', { name, arguments: args });
  if (error || result.isError)
    throw Error(JSON.stringify(error ?? result.content).slice(0, 600));
  const raw = result.content.find((c) => c.type === 'text')?.text;
  if (!raw) return result.structuredContent;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}
export function close() {
  cli.stdin.end();
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function shot(label) {
  const res = await call('browser_screenshot');
  const file = res.screenshotPath ?? res.data?.screenshotPath;
  if (!file) throw Error(JSON.stringify(res).slice(0, 250));
  mkdirSync('evidence', { recursive: true });
  copyFileSync(file, 'evidence/' + label + '.png');
}
