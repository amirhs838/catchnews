'use client';

import { SOURCE_STATUS_LABELS, statusDotClass } from './status-labels';
import { faNum } from '@/lib/news/format-client';
import type { SourceStatus } from '@/lib/news/types';

interface SourceStatusStripProps {
  statuses: SourceStatus[];
  logos: Record<string, string>;
}

/** وضعیت جست‌وجوی هر رسانه + زمان جدیدترین خبر مرتبط هر رسانه */
export function SourceStatusStrip({ statuses, logos }: SourceStatusStripProps) {
  if (statuses.length === 0) return null;
  return (
    <section aria-label="وضعیت رسانه‌ها" className="rounded-xl border bg-card p-3">
      <div className="flex flex-wrap gap-1.5">
        {statuses.map((s) => (
          <span
            key={s.id}
            className="inline-flex max-w-full items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-[11px] leading-4"
            title={`${SOURCE_STATUS_LABELS[s.status]}${s.error ? ` — ${s.error}` : ''}`}
          >
            <img src={logos[s.id] ?? ''} alt="" className="h-3.5 w-3.5 rounded-sm bg-muted object-contain" aria-hidden loading="lazy" />
            <span className="font-medium">{s.id === 'shana' ? 'شانا' : s.id === 'iribnews' ? 'صداوسیما' : s.id === 'spglobal' ? 'پلاتس' : s.id === 'db' ? 'دویچه بانک' : ''}</span>
            <span className={`inline-block h-1.5 w-1.5 rounded-full ${statusDotClass(s.status)}`} aria-hidden />
            <span className="text-muted-foreground">{SOURCE_STATUS_LABELS[s.status]}</span>
            {s.validCount > 0 && (
              <span className="rounded-sm bg-emerald-100 px-1 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                {faNum(s.validCount)}
              </span>
            )}
          </span>
        ))}
      </div>
    </section>
  );
}
