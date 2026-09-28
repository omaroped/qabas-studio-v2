import { addPage, removePage } from '@/lib/server/agentBus';

export const dynamic = 'force-dynamic';

// Each studio page listens here for agent commands. ?page=<id> names the page; &role=bot marks a hidden
// page opened by the Telegram bot (it only gets the bot's commands).
export async function GET(req: Request) {
  const enc = new TextEncoder();
  const q = new URL(req.url).searchParams;
  const page = q.get('page') || Math.random().toString(36).slice(2);
  const bot = q.get('role') === 'bot';
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      // a page whose connection is closed can no longer receive: it is dropped, so commands go to a live page
      const send = (c: unknown) => { try { controller.enqueue(enc.encode(`data: ${JSON.stringify(c)}\n\n`)); } catch { cleanup(); throw new Error('studio page closed'); } };
      addPage({ send, page, bot, since: Date.now() });
      const ping = setInterval(() => { try { controller.enqueue(enc.encode(': ping\n\n')); } catch { cleanup(); } }, 15000);
      cleanup = () => { clearInterval(ping); removePage(send); try { controller.close(); } catch { /* closed */ } };
      req.signal.addEventListener('abort', () => cleanup());
      controller.enqueue(enc.encode(': connected\n\n'));
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' } });
}
