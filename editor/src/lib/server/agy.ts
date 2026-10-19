import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { loadConfig, ensureDir } from './config';

// The in-studio AI chat runs Omar's Antigravity CLI (agy) in headless mode.
// agy runs in its own small folder (data/agy-workspace) whose .agents/mcp_config.json
// gives it ONLY the studio's MCP tools; the studio tab then applies every change live.

export const SERVER_NAME = 'qabas-studio';
export const ALLOW_RULE = `mcp(${SERVER_NAME}/*)`;
const ROOT = process.cwd();

/** Folder agy runs in, with the MCP config pointing at this studio. */
export function agyWorkspace(port: string, page?: string): string {
  const dir = ensureDir(path.join(loadConfig().dataDir, 'agy-workspace'));
  ensureDir(path.join(dir, '.agents'));
  const cfg = { mcpServers: { [SERVER_NAME]: { command: process.execPath, args: [path.join(ROOT, 'scripts', 'mcp-server.mjs')], timeoutSeconds: 300, env: { QABAS_PORT: port, ...(page ? { QABAS_PAGE: page } : {}) } } } }; // QABAS_PAGE: the tab the chat was typed in; timeoutSeconds: generate_image takes about a minute
  const file = path.join(dir, '.agents', 'mcp_config.json');
  const text = JSON.stringify(cfg, null, 2);
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) fs.writeFileSync(file, text);
  return dir;
}

/** Antigravity CLI settings (permissions live here). */
export function agySettingsFile(): string {
  return process.env.QABAS_AGY_SETTINGS_FILE || path.join(os.homedir(), '.gemini', 'antigravity-cli', 'settings.json');
}

export function toolsAllowed(): boolean {
  try {
    const s = JSON.parse(fs.readFileSync(agySettingsFile(), 'utf8'));
    const allow: string[] = s?.permissions?.allow ?? [];
    return allow.includes(ALLOW_RULE) || allow.includes('mcp(*)');
  } catch { return false; }
}

/** Add mcp(qabas-studio/*) to agy's allow list so headless runs may use the studio tools (and nothing else) without asking.
 *  Everything else in the file is kept; the first time, the original is copied to settings.json.qabas-backup. */
export function allowTools(): void {
  const file = agySettingsFile();
  ensureDir(path.dirname(file));
  let s: { permissions?: { allow?: string[] } } & Record<string, unknown> = {};
  if (fs.existsSync(file)) {
    const text = fs.readFileSync(file, 'utf8');
    s = text.trim() ? JSON.parse(text) : {}; // a broken file throws: we never overwrite what we can't read
    if (!fs.existsSync(file + '.qabas-backup')) fs.writeFileSync(file + '.qabas-backup', text);
  }
  const allow = s.permissions?.allow ?? [];
  if (!allow.includes(ALLOW_RULE)) s.permissions = { ...(s.permissions ?? {}), allow: [...allow, ALLOW_RULE] };
  fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
}

/** Is agy installed? Returns its version line, or null. */
export function agyVersion(): string | null {
  const { agyCommand } = loadConfig();
  try {
    const r = spawnSync(agyCommand, ['--version'], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000, encoding: 'utf8' });
    if (r.error) return null;
    return (r.stdout || r.stderr || '').trim().split('\n')[0] || 'installed';
  } catch { return null; }
}
