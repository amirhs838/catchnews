import { NextRequest } from 'next/server';
import { getJob } from '@/lib/news/job-store';
import type { StreamEvent } from '@/lib/news/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * SSE — نمایش تدریجی و زنده نتایج
 * کاربر تا تکمیل جست‌وجوی همه رسانه‌ها منتظر نمی‌ماند.
 */
export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get('jobId');
  const job = jobId ? getJob(jobId) : undefined;
  if (!job) {
    return new Response('job not found', { status: 404 });
  }

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: StreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };

      // رویدادهای اولیه برای اتصال تازه (reconnect)
      send({ type: 'init', jobId: job.id, sources: [] });
      for (const st of job.sourceStatuses.values()) {
        if (st.status !== 'pending') send({ type: 'source', status: { ...st } });
      }
      for (const article of job.results) send({ type: 'result', article });
      if (job.status !== 'running') {
        send({ type: 'summary', summary: job.summary });
        send({ type: 'done', status: job.status });
        controller.close();
        return;
      }

      const listener = (event: StreamEvent) => {
        send(event);
        if (event.type === 'done' || event.type === 'error' || event.type === 'stopped') {
          setTimeout(() => {
            if (!closed) {
              closed = true;
              try { controller.close(); } catch { /* ignore */ }
            }
          }, 100);
        }
      };
      job.emitter.on('event', listener);

      // heartbeat هر ۱۵ ثانیه
      const hb = setInterval(() => {
        if (closed) {
          clearInterval(hb);
          return;
        }
        send({ type: 'heartbeat' });
      }, 15000);

      req.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(hb);
        job.emitter.off('event', listener);
        try { controller.close(); } catch { /* ignore */ }
      });
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
