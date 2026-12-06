import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { SERVER_NAME, studioMcpConfig } from './agy';

const exec = promisify(execFile);
export const claudeCommand = () => process.env.QABAS_CLAUDE_COMMAND || 'claude';

export async function claudeStatus() {
  const options = { timeout: 5000, maxBuffer: 64 * 1024 };
  const version = await exec(claudeCommand(), ['--version'], options).then((r) => r.stdout.trim(), () => null);
  if (!version) return { installed: false, version: null, signedIn: false };
  const signedIn = await exec(claudeCommand(), ['auth', 'status', '--json'], options)
    .then(({ stdout }) => (JSON.parse(stdout) as { loggedIn?: boolean }).loggedIn === true)
    .catch(() => false);
  return { installed: true, version, signedIn };
}

export function claudeArgs(prompt: string, port: string, page?: string, session?: string) {
  return ['-p', '--output-format', 'stream-json', '--verbose', '--tools', '',
    '--setting-sources', '', '--strict-mcp-config', '--mcp-config', JSON.stringify(studioMcpConfig(port, page)),
    '--allowedTools', `mcp__${SERVER_NAME}__*`, ...(session ? ['--resume', session] : []), '--', prompt];
}
