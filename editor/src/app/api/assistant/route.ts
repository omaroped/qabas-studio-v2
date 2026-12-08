import path from 'path';
import { spawn, ChildProcess } from 'child_process';
import { ensureDir } from '@/lib/server/config';
import { loadConfig } from '@/lib/server/config';
import protocol from '@/lib/ai/postProtocol.json';
import { agyWorkspace, agyVersion, toolsAllowed, agySettingsFile, ALLOW_RULE } from '@/lib/server/agy';
import { claudeArgs, claudeCommand, claudeStatus } from '@/lib/server/claudeCode';

/** Longest one run of agy may take. */
const RUN_LIMIT_MS = Number(process.env.QABAS_AGY_LIMIT_MS) || 10 * 60 * 1000; // the env value is for the test studio only
export const dynamic = 'force-dynamic';

// In-studio AI chat → Antigravity CLI (agy) in headless mode → studio MCP tools → the open studio tab.
// The browser gets newline-delimited JSON: {type:'init'|'tool'|'delta'|'result', ...}.

const POST_PROTOCOL = protocol.lines.join('\n'); // the shared step-by-step way to make a post
const PREAMBLE = `You are the design assistant inside Qabas Studio, Omar's editor for Arabic poetry posts on Instagram (@qab.asa).
Rules: use ONLY the qabas-studio MCP tools (studio_state, studio_catalog, studio_do, studio_batch, studio_export). Never run shell commands, never read or edit files.
Start with studio_do {action:"brief"} (once per conversation): Omar's taste (fonts he hid, his rules), the style ids, the fonts and the open post — obey it. Apply changes directly; use studio_batch for several changes, make_post for a post from a text, make_series for a series. Keep Arabic tashkeel unless asked. The قَبَس brand mark is a logo element in the logo font OYMandisa.
When Omar asks to draw anything (a shape, icon, logo, ornament, frame, a 3D-looking object), call studio_do {action:"draw"}: shape for a ready shape, or parts = [{d (an SVG path) | shape, fill}] for a picture you design yourself. A 3D look is several flat faces, each its own part with a lighter or darker fill (a pyramid = two or three triangles sharing the top point). Change it later with edit_drawing. Never answer with ASCII art or say you cannot draw.
When Omar says he likes or dislikes something, record it (rate_post, hide_font, favorite_font or add_rule).
Answer in one or two short sentences, in the language Omar writes in.
${POST_PROTOCOL}

Omar: `;

const g = globalThis as unknown as { __qabasAgy?: ChildProcess | null };

export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get('agent') === 'claude-code') return Response.json(await claudeStatus());
  const version = agyVersion();
  return Response.json({ installed: !!version, version, allowed: toolsAllowed(), settingsFile: agySettingsFile(), rule: ALLOW_RULE });
}

export async function POST(req: Request) {
  let body: { message?: unknown; conversationId?: unknown; stub?: unknown; page?: unknown; agent?: unknown };
  try { body = await req.json(); } catch { return Response.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const { message, conversationId, page, agent = 'agy' } = body ?? {};
  if (agent !== 'agy' && agent !== 'claude-code') return Response.json({ error: 'Unknown local agent.' }, { status: 400 });
  const claude = agent === 'claude-code', stub = !claude && body?.stub === true;
  if (typeof message !== 'string' || !message.trim()) return Response.json({ error: 'Empty message.' }, { status: 400 });
  // the id goes to agy as a command-line value: only an id shape, never something that reads as an option
  if (conversationId != null && (typeof conversationId !== 'string' || !/^[^\s-]\S{0,199}$/.test(conversationId))) return Response.json({ error: 'Invalid conversation id.' }, { status: 400 });
  if (claude && conversationId && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(conversationId)) return Response.json({ error: 'Invalid Claude Code session.' }, { status: 400 });
  const name = claude ? 'Claude Code' : 'Antigravity CLI';
  if (g.__qabasAgy) return Response.json({ error: 'The assistant is still working on the last message.' }, { status: 409 });

  const cfg = loadConfig();
  const port = new URL(req.url).port || '8765';
  const pageId = typeof page === 'string' && /^[\w-]{1,40}$/.test(page) ? page : undefined;
  const cwd = claude ? ensureDir(path.join(cfg.dataDir, 'claude-workspace')) : agyWorkspace(port, pageId);
  const prompt = conversationId ? message.trim() : PREAMBLE + message.trim();
  // stub = the bundled stand-in used by the click test (a fixed script, never a command from the request)
  const [cmd, pre] = stub ? [process.execPath, [path.join(process.cwd(), 'scripts', 'tests', 'stubs', 'agy-stub.mjs')]] : [claude ? claudeCommand() : cfg.agyCommand, [] as string[]];
  const args = claude ? claudeArgs(prompt, port, pageId, conversationId ?? undefined)
    : [...pre, '-p', prompt, '--output-format', 'stream-json', ...(conversationId ? ['--conversation', conversationId] : []), ...(stub ? [] : cfg.agyArgs)];

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const send = (o: unknown) => { if (!closed) try { controller.enqueue(enc.encode(JSON.stringify(o) + '\n')); } catch { /* closed */ } };
      // the lock is released only when agy has really exited (see release()): a closed stream with a live agy must not let a second run start
      const finish = () => { if (closed) return; closed = true; try { controller.close(); } catch { /* closed */ } };
      let child: ChildProcess;
      try {
        // stdin closed: agy waits forever on an open stdin pipe
        child = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, QABAS_PORT: port, ...(pageId ? { QABAS_PAGE: pageId } : {}) } });
      } catch (e) {
        send({ type: 'result', error: `Could not start "${cmd}": ${(e as Error).message}` }); finish(); return;
      }
      g.__qabasAgy = child;
      const release = () => { clearTimeout(limit); if (g.__qabasAgy === child) g.__qabasAgy = null; };
      // a hung agy would hold the lock (409 for everyone) for ever: stop it after RUN_LIMIT_MS and say why
      const limit = setTimeout(() => {
        console.error(`assistant: ${name} ran longer than ${RUN_LIMIT_MS / 1000}s; stopping it`);
        send({ type: 'result', error: `The AI took too long and was stopped. Try a smaller request.` });
        gotResult = true; try { child.kill('SIGTERM'); } catch (e) { console.error('assistant: could not stop agy', e); }
        setTimeout(() => { if (child.exitCode === null && child.signalCode === null) { try { child.kill('SIGKILL'); } catch (e) { console.error('assistant: SIGKILL failed', e); } } }, 5000);
        finish();
      }, RUN_LIMIT_MS);
      let buf = '', stderr = '', plain = '', gotResult = false, conv = conversationId ?? null;
      const onLine = (line: string) => {
        if (!line.trim()) return;
        let ev: Record<string, any>;
        try { ev = JSON.parse(line); } catch { plain += line + '\n'; send({ type: 'delta', text: line + '\n' }); return; }
        if (claude) {
          if (ev.type === 'system' && ev.subtype === 'init') {
            conv = ev.session_id ?? conv;
            send({ type: 'init', conversationId: conv });
          } else if (ev.type === 'assistant' && Array.isArray(ev.message?.content)) {
            for (const block of ev.message.content) {
              if (block.type === 'tool_use' && typeof block.name === 'string') send({ type: 'tool', name: block.name });
            }
          } else if (ev.type === 'result') {
            gotResult = true; conv = ev.session_id ?? conv;
            const error = ev.is_error || ev.subtype !== 'success';
            const detail = ev.result || ev.errors?.join('\n');
            send({ type: 'result', conversationId: conv, response: error ? '' : detail, error: error ? detail || 'Claude Code stopped before completing the request.' : undefined, seconds: ev.duration_ms / 1000 });
          }
        } else if (ev.event === 'init') { conv = ev.conversation_id ?? conv; send({ type: 'init', conversationId: conv }); }
        else if (ev.event === 'step_update') {
          const su = ev.step_update ?? {};
          if (su.tool_name && su.state === 'ACTIVE') send({ type: 'tool', name: su.tool_name });
          if (su.text_delta) send({ type: 'delta', text: su.text_delta });
        } else if (ev.event === 'result') {
          const r = ev.result ?? {};
          gotResult = true; conv = r.conversation_id ?? conv;
          send({ type: 'result', conversationId: conv, response: r.response ?? '', error: r.error || (r.status && !/success|ok|done|complete/i.test(r.status) ? `agy status: ${r.status}` : undefined), tokens: r.usage?.total_tokens, seconds: r.duration_seconds });
        }
      };
      child.stdout!.setEncoding('utf8').on('data', (d: string) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); } });
      child.stderr!.setEncoding('utf8').on('data', (d: string) => { stderr = (stderr + d).slice(-4000); });
      child.on('error', (e: NodeJS.ErrnoException) => {
        send({ type: 'result', error: e.code === 'ENOENT' ? `${name} was not found. Reopen Connect an agent for setup instructions.` : e.message });
        gotResult = true; release(); finish();
      });
      child.on('close', (code) => {
        release();
        if (buf.trim()) onLine(buf);
        if (!gotResult) send({ type: 'result', conversationId: conv, response: code === 0 ? plain.trim() : '', error: code === 0 && plain.trim() ? undefined : (stderr.trim().split('\n').slice(-3).join(' ') || `${name} stopped (exit ${code}) without an answer.`) });
        finish();
      });
      req.signal.addEventListener('abort', () => { try { child.kill('SIGTERM'); } catch { /* gone */ } finish(); });
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' } });
}
