import { bus } from '@/lib/server/agentBus';

export const dynamic = 'force-dynamic';

// The studio tab listens here for agent commands.
export async function GET(req: Request) {
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const push = (c: unknown) => { try { controller.enqueue(enc.encode(`data: ${JSON.stringify(c)}\n\n`)); } catch { /* closed */ } };
      bus.clients.push(push);
      const ping = setInterval(() => { try { controller.enqueue(enc.encode(': ping\n\n')); } catch { /* closed */ } }, 15000);
      cleanup = () => { clearInterval(ping); bus.clients = bus.clients.filter((c) => c !== push); try { controller.close(); } catch { /* closed */ } };
      req.signal.addEventListener('abort', () => cleanup());
      controller.enqueue(enc.encode(': connected\n\n'));
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' } });
}
