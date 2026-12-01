'use client';

import { Clock, Database, CheckCircle2, AlertTriangle, Globe, Newspaper, Timer, RefreshCcw } from 'lucide-react';
import { faNum, formatDuration } from '@/lib/news/format-client';
import type { SearchSummary } from '@/lib/news/types';

interface ResultsSummaryProps {
  summary: SearchSummary | null;
  running: boolean;
}

function Stat({ icon: Icon, label, value, tone }: { icon: React.ElementType; label: string; value: string; tone?: 'ok' | 'warn' }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border bg-card px-3 py-2">
      <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className={`h-3 w-3 ${tone === 'ok' ? 'text-emerald-600' : tone === 'warn' ? 'text-amber-600' : ''}`} aria-hidden />
        {label}
      </span>
      <span className="text-[15px] font-bold tabular-nums leading-5">{value}</span>
    </div>
  );
}

export function ResultsSummary({ summary, running }: ResultsSummaryProps) {
  if (!summary) return null;
  const newest = summary.newestAtUtc
    ? new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(summary.newestAtUtc))
    : '—';

  return (
    <section aria-label="خلاصه نتایج" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
      <Stat icon={Newspaper} label="اخبار معتبر یافت‌شده" value={faNum(summary.totalResults)} tone="ok" />
      <Stat icon={Globe} label="رسانه‌های انتخاب‌شده" value={faNum(summary.selectedSources)} />
      <Stat icon={Database} label="رسانه‌های بررسی‌شده" value={`${faNum(summary.checkedSources)}/${faNum(summary.selectedSources)}`} />
      <Stat icon={CheckCircle2} label="رسانه‌های دارای نتیجه" value={faNum(summary.sourcesWithResults)} tone="ok" />
      <Stat icon={AlertTriangle} label="رسانه‌های دارای محدودیت/خطا" value={faNum(summary.sourcesWithIssues)} tone="warn" />
      <Stat icon={Clock} label="زمان جدیدترین خبر" value={newest} />
      <Stat icon={Timer} label="مدت اجرای جست‌وجو" value={formatDuration(summary.durationMs)} />
      <Stat
        icon={RefreshCcw}
        label="آخرین به‌روزرسانی"
        value={
          summary.latestUpdateAt
            ? new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(summary.latestUpdateAt))
            : '—'
        }
      />
    </section>
  );
}
