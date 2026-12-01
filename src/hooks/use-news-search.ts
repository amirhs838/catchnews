'use client';

// ─────────────────────────────────────────────────────────────
// هوک جست‌وجوی زنده — دریافت تدریجی نتایج با SSE
// ─────────────────────────────────────────────────────────────

import { useCallback, useRef, useState } from 'react';
import type { ArticleDTO, SearchRequest, SearchSummary, SourceStatus, StreamEvent } from '@/lib/news/types';

export interface SearchState {
  running: boolean;
  jobId: string | null;
  articles: ArticleDTO[];
  statuses: Record<string, SourceStatus>;
  summary: SearchSummary | null;
  error: string | null;
  startedAt: number | null;
}

const initialState: SearchState = {
  running: false,
  jobId: null,
  articles: [],
  statuses: {},
  summary: null,
  error: null,
  startedAt: null,
};

export function useNewsSearch() {
  const [state, setState] = useState<SearchState>(initialState);
  const esRef = useRef<EventSource | null>(null);
  const articlesRef = useRef<Map<string, ArticleDTO>>(new Map());

  const stop = useCallback(() => {
    const { jobId } = state;
    if (jobId) {
      fetch(`/api/search?jobId=${jobId}`, { method: 'DELETE' }).catch(() => {});
    }
    esRef.current?.close();
    esRef.current = null;
  }, [state]);

  const start = useCallback((request: SearchRequest) => {
    esRef.current?.close();
    esRef.current = null;
    articlesRef.current = new Map();
    setState({ ...initialState, running: true, startedAt: Date.now() });

    fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({ error: 'خطا در جست‌وجو' }));
          throw new Error(data.error || 'خطا در جست‌وجو');
        }
        return res.json() as Promise<{ jobId: string }>;
      })
      .then(({ jobId }) => {
        setState((s) => ({ ...s, jobId }));
        const es = new EventSource(`/api/search/stream?jobId=${jobId}`);
        esRef.current = es;
        es.onmessage = (ev) => {
          let event: StreamEvent;
          try {
            event = JSON.parse(ev.data) as StreamEvent;
          } catch {
            return;
          }
          switch (event.type) {
            case 'init': {
              const map: Record<string, SourceStatus> = {};
              for (const s of event.sources) {
                map[s.id] = { id: s.id, status: 'pending', rawCount: 0, validCount: 0, latestAtUtc: null, latestHasTime: false, error: null, checkedAt: null };
              }
              setState((prev) => ({ ...prev, statuses: { ...map, ...prev.statuses } }));
              break;
            }
            case 'source':
              setState((prev) => ({ ...prev, statuses: { ...prev.statuses, [event.status.id]: event.status } }));
              break;
            case 'result': {
              articlesRef.current.set(event.article.fingerprint, event.article);
              const list = [...articlesRef.current.values()];
              setState((prev) => ({ ...prev, articles: list }));
              break;
            }
            case 'summary':
              setState((prev) => ({ ...prev, summary: event.summary }));
              break;
            case 'done':
              setState((prev) => ({ ...prev, running: false, summary: prev.summary ? { ...prev.summary, running: false } : null }));
              es.close();
              esRef.current = null;
              break;
            case 'stopped':
              setState((prev) => ({ ...prev, running: false }));
              es.close();
              esRef.current = null;
              break;
            case 'error':
              setState((prev) => ({ ...prev, running: false, error: event.message }));
              es.close();
              esRef.current = null;
              break;
            case 'heartbeat':
              break;
          }
        };
        es.onerror = () => {
          es.close();
          esRef.current = null;
          setState((prev) => ({ ...prev, running: false }));
        };
      })
      .catch((e: Error) => {
        setState((prev) => ({ ...prev, running: false, error: e.message }));
      });
  }, []);

  return { ...state, start, stop, resetError: () => setState((p) => ({ ...p, error: null })) };
}
