'use client';

import { Zap, ExternalLink } from 'lucide-react';
import { formatArticleTime, relativeFa, faNum } from '@/lib/news/format-client';
import type { ArticleDTO } from '@/lib/news/types';

interface LatestNewsCardProps {
  article: ArticleDTO | null;
  now: Date;
  lastSearchAt: number | null;
}

/** بخش اختصاصی «آخرین خبر یافت‌شده» — جدیدترین خبر با زمان انتشار معتبر تأییدشده */
export function LatestNewsCard({ article, now, lastSearchAt }: LatestNewsCardProps) {
  if (!article) return null;
  const d = article.publishedAtUtc ? new Date(article.publishedAtUtc) : null;

  return (
    <section
      className="rounded-xl border border-primary/30 bg-gradient-to-l from-primary/8 via-primary/4 to-transparent p-4 shadow-sm"
      aria-label="آخرین خبر یافت‌شده"
    >
      <div className="flex items-center gap-2 pb-2">
        <Zap className="h-4 w-4 text-primary news-live-dot" aria-hidden />
        <h2 className="text-[13px] font-bold text-primary">آخرین خبر یافت‌شده</h2>
        {lastSearchAt && (
          <span className="text-[10px] text-muted-foreground">
            (آخرین جست‌وجو:{' '}
            {new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(lastSearchAt))})
          </span>
        )}
      </div>
      <a
        href={article.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group block rounded-lg p-1 transition-colors hover:bg-accent/50"
      >
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h3 className="text-[15px] font-semibold leading-6 group-hover:text-primary">{article.titleOriginal}</h3>
          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        </div>
        {article.titlePersian && <p className="mt-0.5 text-[13px] text-muted-foreground">{article.titlePersian}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
          <span className="font-medium text-foreground">{article.sourceName}</span>
          <span aria-hidden>•</span>
          <span suppressHydrationWarning>
            {d ? `${formatArticleTime(article)} — ${relativeFa(d, now)}` : formatArticleTime(article)}
          </span>
        </div>
      </a>
    </section>
  );
}
