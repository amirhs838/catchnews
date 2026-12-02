'use client';

import { useState, useRef, useEffect } from 'react';
import {
  ExternalLink,
  Copy,
  BookmarkPlus,
  BookmarkCheck,
  Lock,
  HelpCircle,
  Clock3,
  Inbox,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { formatArticleTime, relativeFa, faNum } from '@/lib/news/format-client';
import type { ArticleDTO } from '@/lib/news/types';
import { toast } from 'sonner';

interface NewsListProps {
  articles: ArticleDTO[];
  running: boolean;
  sortMode: 'newest' | 'oldest' | 'relevance';
  savedFingerprints: Set<string>;
  onSave: (article: ArticleDTO) => void;
  now: Date;
}

function AccessBadge({ status }: { status: string }) {
  if (status === 'unknown') {
    return (
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[10px] text-amber-700 border-amber-300">
              <HelpCircle className="h-3 w-3" /> وضعیت دسترسی نامشخص
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="text-[11px]">
            دسترسی عمومی و رایگان این ناشر به‌صورت رسمی تأیید نشده است
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
  return null;
}

function NewsRow({ article, index, saved, onSave, now }: { article: ArticleDTO; index: number; saved: boolean; onSave: () => void; now: Date }) {
  const published = article.publishedAtUtc ? new Date(article.publishedAtUtc) : null;
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(article.url);
      setCopied(true);
      toast.success('لینک خبر کپی شد');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('کپی لینک ناموفق بود');
    }
  };

  return (
    <article className="news-row-enter group flex items-start gap-3 border-b px-3 py-2.5 transition-colors last:border-0 hover:bg-accent/40 sm:px-4">
      <span className="mt-1 w-6 shrink-0 text-center text-[11px] font-medium tabular-nums text-muted-foreground">
        {faNum(index + 1)}
      </span>
      <img
        src={`https://www.google.com/s2/favicons?domain=${article.sourceDomain}&sz=32`}
        alt={`لوگوی ${article.sourceName}`}
        className="mt-0.5 h-5 w-5 shrink-0 rounded-sm bg-muted object-contain"
        loading="lazy"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-[12px] font-semibold">{article.sourceName}</span>
          <span className="text-[10px] text-muted-foreground" dir="ltr">{article.sourceNameEn}</span>
          {article.isNew && (
            <Badge className="h-4 bg-emerald-600 px-1.5 text-[9px] leading-4 text-white">جدید</Badge>
          )}
          <AccessBadge status={article.publicAccessStatus} />
          {article.datePrecision === 'day' && (
            <Badge variant="outline" className="h-4 gap-1 px-1.5 text-[9px] text-muted-foreground">
              <Clock3 className="h-2.5 w-2.5" /> ساعت انتشار نامشخص
            </Badge>
          )}
        </div>

        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="block text-[14px] font-medium leading-6 hover:text-primary"
        >
          {article.titleOriginal}
        </a>
        {article.titlePersian && (
          <p className="text-[13px] leading-5 text-foreground/80">{article.titlePersian}</p>
        )}
        {article.description && (
          <p className="line-clamp-2 text-[12px] leading-5 text-muted-foreground">{article.description}</p>
        )}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
          <span suppressHydrationWarning>
            {published ? `${formatArticleTime(article)} — ${relativeFa(published, now)}` : formatArticleTime(article)}
          </span>
          {article.matchedKeywords.length > 0 && (
            <>
              <span aria-hidden>•</span>
              <span>تطبیق: {article.matchedKeywords.slice(0, 2).join('، ')}</span>
            </>
          )}
          <span aria-hidden>•</span>
          <span>امتیاز ارتباط: {faNum(article.relevanceScore)}</span>
          {article.discoveredByEngines.length > 0 && (
            <>
              <span aria-hidden>•</span>
              <span dir="ltr" className="text-[10px]">{article.discoveredByEngines.join(', ')}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7" asChild>
                <a href={article.url} target="_blank" rel="noopener noreferrer" aria-label="مشاهده خبر اصلی">
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </TooltipTrigger>
            <TooltipContent className="text-[11px]">مشاهده خبر اصلی</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={copyLink} aria-label="کپی لینک">
                <Copy className={`h-3.5 w-3.5 ${copied ? 'text-emerald-600' : ''}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent className="text-[11px]">کپی لینک</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onSave} aria-label="ذخیره خبر">
                {saved ? <BookmarkCheck className="h-3.5 w-3.5 text-primary" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent className="text-[11px]">{saved ? 'ذخیره شده' : 'ذخیره خبر'}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </article>
  );
}

export function NewsList({ articles, running, sortMode, savedFingerprints, onSave, now }: NewsListProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // بدون اسکرول اجباری؛ فقط برای اطلاع رندر
    void listRef.current;
  }, [articles.length]);

  if (articles.length === 0) {
    return (
      <div className="rounded-xl border bg-card" aria-live="polite">
        {running ? (
          <div className="space-y-3 p-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-5 w-5 rounded" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
            <p className="pb-2 text-center text-[12px] text-muted-foreground">
              در حال دریافت نتایج از رسانه‌ها… اولین نتایج به‌محض اعتبارسنجی نمایش داده می‌شوند
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 p-10 text-center">
            <Inbox className="h-8 w-8 text-muted-foreground/50" aria-hidden />
            <p className="text-[14px] font-medium">هنوز خبری یافت نشده</p>
            <p className="max-w-md text-[12px] leading-5 text-muted-foreground">
              کلمه کلیدی فارسی یا انگلیسی را وارد کرده و جست‌وجو را آغاز کنید. نتایج به‌صورت زنده و مرتب‌شده بر اساس زمان واقعی انتشار نمایش داده می‌شوند.
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card overflow-hidden" ref={listRef} aria-label="فهرست اخبار">
      <div className="flex items-center justify-between border-b bg-muted/50 px-4 py-2">
        <span className="text-[12px] font-semibold">
          {faNum(articles.length)} خبر معتبر — {sortMode === 'newest' ? 'جدیدترین' : sortMode === 'oldest' ? 'قدیمی‌ترین' : 'مرتبط‌ترین'}
        </span>
        <span className="text-[10px] text-muted-foreground">
          {running ? 'در حال دریافت تدریجی نتایج…' : 'مرتب‌سازی بر اساس زمان واقعی انتشار به وقت تهران'}
        </span>
      </div>
      <div className="max-h-[62vh] overflow-y-auto news-scroll">
        {articles.map((a, i) => (
          <NewsRow
            key={a.fingerprint}
            article={a}
            index={i}
            saved={savedFingerprints.has(a.fingerprint)}
            onSave={() => onSave(a)}
            now={now}
          />
        ))}
      </div>
    </div>
  );
}
