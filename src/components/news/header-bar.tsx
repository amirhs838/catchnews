'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Radio, History, Settings, Satellite, Newspaper, Radar, Send, Bot, Inbox, Globe2, Building2, PackageSearch } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { tehranClock, tehranTodayLabel, faNum } from '@/lib/news/format-client';

interface HeaderBarProps {
  onOpenHistory: () => void;
  onOpenSaved: () => void;
  onOpenSettings: () => void;
  onOpenMonitor: () => void;
  onOpenCoverage: () => void;
  onOpenTelegram?: () => void;
  onOpenAi?: () => void;
  onOpenEditorial?: () => void;
  onOpenSources?: () => void;
  savedCount: number;
}

export function HeaderBar({ onOpenHistory, onOpenSaved, onOpenSettings, onOpenMonitor, onOpenCoverage, onOpenTelegram, onOpenAi, onOpenEditorial, onOpenSources, savedCount }: HeaderBarProps) {
  const [now, setNow] = useState<Date | null>(null);
  const [engine, setEngine] = useState<{ ok: boolean; latencyMs: number } | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setNow(new Date()));
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const check = () => {
      fetch('/api/health')
        .then((r) => r.json())
        .then((d) => alive && setEngine({ ok: !!d.ok, latencyMs: d.latencyMs }))
        .catch(() => alive && setEngine({ ok: false, latencyMs: 0 }));
    };
    check();
    const t = setInterval(check, 60000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Satellite className="h-5 w-5" aria-hidden />
          </span>
          <div className="leading-tight">
            <h1 className="text-[15px] font-bold tracking-tight">سامانه رصد اخبار</h1>
            <p className="hidden text-[11px] text-muted-foreground sm:block">جست‌وجو و پایش لحظه‌ای ۱۹ رسانه منتخب</p>
          </div>
        </div>

        <div className="mx-1 hidden items-center gap-1.5 md:flex" aria-label="وضعیت موتور جست‌وجو">
          <span
            className={`news-live-dot inline-block h-2 w-2 rounded-full ${engine?.ok ? 'bg-emerald-500' : engine ? 'bg-red-500' : 'bg-zinc-400'}`}
          />
          <span className="text-[11px] text-muted-foreground">
            {engine ? (engine.ok ? `موتور جست‌وجو فعال (${faNum(engine.latencyMs)}ms)` : 'موتور جست‌وجو غیرفعال') : 'بررسی وضعیت موتور…'}
          </span>
        </div>

        <div className="mr-auto flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-lg border bg-card px-3 py-1.5 sm:flex" aria-label="ساعت زنده تهران">
            <Radio className="h-3.5 w-3.5 text-primary" aria-hidden />
            <time className="font-mono text-[13px] font-semibold tabular-nums" suppressHydrationWarning>
              {now ? `${tehranClock(now)} به وقت تهران` : '—'}
            </time>
            <span className="hidden text-[11px] text-muted-foreground lg:inline" suppressHydrationWarning>
              {now ? tehranTodayLabel(now) : ''}
            </span>
          </div>

          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenSaved} aria-label="اخبار ذخیره‌شده" className="relative">
                  <Newspaper className="h-[18px] w-[18px]" />
                  {savedCount > 0 && (
                    <Badge className="absolute -left-1 -top-1 h-4 min-w-4 px-1 text-[9px] leading-4" variant="default">
                      {faNum(savedCount)}
                    </Badge>
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>اخبار ذخیره‌شده</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenMonitor} aria-label="پایش خودکار">
                  <Radar className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>پایش خودکار کلمات کلیدی</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenCoverage} aria-label="پوشش محصولات کالایی">
                  <PackageSearch className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>پوشش محصولات کالایی — اخبار هر محصول/گرید و دلیل انتخاب</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenHistory} aria-label="تاریخچه جست‌وجو">
                  <History className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>تاریخچه جست‌وجو</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenTelegram} aria-label="اتصال به تلگرام">
                  <Send className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>اتصال به تلگرام</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenAi} aria-label="تنظیمات هوش مصنوعی">
                  <Bot className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>تنظیمات هوش مصنوعی</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenEditorial} aria-label="صف تحریریه">
                  <Inbox className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>صف تحریریه</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" asChild aria-label="نیوزروم تحریریه">
                  <Link href="/newsroom">
                    <Building2 className="h-[18px] w-[18px]" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>نیوزروم تحریریه — اخبار تأییدشده و ایجاد پست</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenSources} aria-label="مدیریت رسانه‌ها">
                  <Globe2 className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>مدیریت رسانه‌ها (افزودن/حذف)</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" onClick={onOpenSettings} aria-label="تنظیمات و مدیریت">
                  <Settings className="h-[18px] w-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>مدیریت و تنظیمات</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </div>
    </header>
  );
}
