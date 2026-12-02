// ─────────────────────────────────────────────────────────────
// Job Store — رجیستری درون‌حافظه‌ای جست‌وجوها با پخش رویداد SSE
// ─────────────────────────────────────────────────────────────

import { EventEmitter } from 'events';
import type { StreamEvent, SourceStatus, ArticleDTO, SearchRequest, SearchSummary } from './types';

export interface RunningJob {
  id: string;
  request: SearchRequest;
  emitter: EventEmitter;
  status: 'running' | 'done' | 'stopped' | 'error';
  sourceStatuses: Map<string, SourceStatus>;
  results: ArticleDTO[];
  summary: SearchSummary;
  stopped: boolean;
  startedAt: number;
  finishedAtMs: number | null;
  persistedIds: Set<number>;
}

const MAX_FINISHED_JOBS = 12;
// رجیستری روی globalThis نگه داشته می‌شود تا در Dev (HMR/Turbopack) که هر Route
// ممکن است نمونه مستقل از این ماژول داشته باشد، همه Routeها به یک Map مشترک
// دسترسی داشته باشند و SSE حتماً job ساخته‌شده را پیدا کند.
interface JobStoreRegistry {
  jobs: Map<string, RunningJob>;
  finishedOrder: string[];
}
const g = globalThis as unknown as { __newsJobRegistry?: JobStoreRegistry };
const registry: JobStoreRegistry = (g.__newsJobRegistry ??= { jobs: new Map<string, RunningJob>(), finishedOrder: [] });
const jobs = registry.jobs;
const finishedOrder = registry.finishedOrder;

export function createJob(id: string, request: SearchRequest): RunningJob {
  const emitter = new EventEmitter();
  emitter.setMaxListeners(30);
  const sourceStatuses = new Map<string, SourceStatus>();
  for (const sid of request.sources) {
    sourceStatuses.set(sid, {
      id: sid,
      status: 'pending',
      rawCount: 0,
      validCount: 0,
      latestAtUtc: null,
      latestHasTime: false,
      error: null,
      checkedAt: null,
    });
  }
  const job: RunningJob = {
    id,
    request,
    emitter,
    status: 'running',
    sourceStatuses,
    results: [],
    summary: {
      totalResults: 0,
      selectedSources: request.sources.length,
      checkedSources: 0,
      sourcesWithResults: 0,
      sourcesWithIssues: 0,
      newestAtUtc: null,
      latestUpdateAt: new Date().toISOString(),
      durationMs: 0,
      running: true,
    },
    stopped: false,
    startedAt: Date.now(),
    finishedAtMs: null,
    persistedIds: new Set(),
  };
  jobs.set(id, job);
  return job;
}

export function getJob(id: string): RunningJob | undefined {
  return jobs.get(id);
}

export function emit(job: RunningJob, event: StreamEvent): void {
  job.emitter.emit('event', event);
}

export function publish(job: RunningJob, event: StreamEvent): void {
  emit(job, event);
}

export function stopJob(id: string): boolean {
  const job = jobs.get(id);
  if (!job) return false;
  job.stopped = true;
  return true;
}

export function finishJob(job: RunningJob, status: 'done' | 'stopped' | 'error'): void {
  job.status = status;
  job.finishedAtMs = Date.now();
  job.summary.running = false;
  job.summary.durationMs = Date.now() - job.startedAt;
  job.summary.latestUpdateAt = new Date().toISOString();
  // نگهداری تعداد محدودی job نهایی‌شده برای پایش/خروجی
  if (!finishedOrder.includes(job.id)) finishedOrder.push(job.id);
  while (finishedOrder.length > MAX_FINISHED_JOBS) {
    const old = finishedOrder.shift();
    if (old && jobs.get(old)?.status !== 'running') jobs.delete(old);
  }
}

/** آخرین jobهای نهایی‌شده برای خروجی گرفتن پس از قطع SSE */
export function getRecentFinishedJobs(): RunningJob[] {
  return finishedOrder.map((id) => jobs.get(id)).filter((j): j is RunningJob => !!j);
}

export function isSearResultAcceptable(): boolean {
  return true;
}

export type { SearchRequest, ArticleDTO, SearchSummary };
