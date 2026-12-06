'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, Loader2 } from 'lucide-react';
import { HeaderBar } from '@/components/news/header-bar';
import { SearchPanel, SearchPanelValue, tehranLocalToUtcIso } from '@/components/news/search-panel';
import { SourceFilter, type SourceRow } from '@/components/news/source-filter';
import { ResultsSummary } from '@/components/news/results-summary';
import { LatestNewsCard } from '@/components/news/latest-news-card';
import { SourceStatusStrip } from '@/components/news/source-status-strip';
import { NewsList } from '@/components/news/news-list';
import { HistoryDialog, SavedDialog, MonitorDialog, SettingsDialog, CommodityCoverageDialog } from '@/components/news/dialogs';
import { TelegramDialog, AiDialog, EditorialQueueDialog } from '@/components/news/editorial-dialogs';
import { SourceDialog } from '@/components/news/source-dialog';
import { useNewsSearch } from '@/hooks/use-news-search';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import type { ArticleDTO } from '@/lib/news/types';

const EMPTY_PANEL: SearchPanelValue = {
  faKeyword: '',
  enKeyword: '',
  synonyms: '',
  exclude: '',
  timeRange: 'h24',
  customStart: '',
  customEnd: '',
  matchMode: 'phrase',
  mode: 'quick',
  autoTranslate: true,
};

export default function Home() {
  const search = useNewsSearch();
  const [panel, setPanel] = useState<SearchPanelValue>(EMPTY_PANEL);
  const [allSources, setAllSources] = useState<SourceRow[]>([]);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<'newest' | 'oldest' | 'relevance'>('newest');
  const [now, setNow] = useState<Date>(new Date());
  const [lastSearchAt, setLastSearchAt] = useState<number | null>(null);
  const [savedFingerprints, setSavedFingerprints] = useState<Set<string>>(new Set());
  const [savedCount, setSavedCount] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [telegramOpen, setTelegramOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [editorialOpen, setEditorialOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const lastRequestRef = useRef<SearchPanelValue | null>(null);
  const startedRef = useRef<number | null>(null);

  // ساعت سیستم برای محاسبه مدت زمان سپری‌شده (به‌روزرسانی دوره‌ای)
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  // بارگذاری رسانه‌ها
  useEffect(() => {
    fetch('/api/sources')
      .then((r) => r.json())
      .then((d) => {
        const rows: SourceRow[] = d.sources ?? [];
        setAllSources(rows);
        setSelectedSources(rows.filter((s) => s.enabled).map((s) => s.id));
      })
      .catch(() => {});
  }, []);

  // شمارش اخبار ذخیره‌شده
  const loadSavedCount = useCallback(() => {
    fetch('/api/saved')
      .then((r) => r.json())
      .then((d) => {
        const items = d.items ?? [];
        setSavedCount(items.length);
        setSavedFingerprints(new Set(items.map((i: { fingerprint: string }) => i.fingerprint)));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadSavedCount();
  }, [loadSavedCount]);

  // پایش دوره‌ای: بررسی هر ۶۰ ثانیه در پس‌زمینه
  useEffect(() => {
    const t = setInterval(() => {
      fetch('/api/monitor/run', { method: 'POST' })
        .then((r) => r.json())
        .then((d) => {
          if (d.results?.some((r: { newCount: number }) => r.newCount > 0)) {
            toast.info('پایش خودکار: خبر جدید یافت شد', { description: 'کلمات کلیدی تحت پایش به‌روزرسانی شدند' });
          }
        })
        .catch(() => {});
    }, 120000);
    return () => clearInterval(t);
  }, []);

  const doSearch = useCallback(
    (override?: Partial<SearchPanelValue>) => {
      const p = { ...panel, ...override };
      lastRequestRef.current = p;
      const request = {
        faKeyword: p.faKeyword,
        enKeyword: p.enKeyword,
        synonyms: p.synonyms,
        exclude: p.exclude,
        timeRange: p.timeRange,
        customStart: p.timeRange === 'custom' ? tehranLocalToUtcIso(p.customStart) : null,
        customEnd: p.timeRange === 'custom' ? tehranLocalToUtcIso(p.customEnd) : null,
        matchMode: p.matchMode,
        mode: p.mode,
        sources: selectedSources,
        autoTranslate: p.autoTranslate,
      };
      startedRef.current = Date.now();
      setLastSearchAt(Date.now());
      search.start(request);
    },
    [panel, selectedSources, search],
  );

  const onSearch = () => doSearch();
  const onRefresh = () => {
    if (lastRequestRef.current) doSearch();
    else toast.error('ابتدا جست‌وجو را آغاز کنید');
  };
  const onStop = () => search.stop();

  // ── مرتب‌سازی سراسری سمت کاربر ──
  const sorted = useMemo(() => {
    const list = [...search.articles];
    const timed = list.filter((a) => a.publishedAtUtc);
    const dayOnly = list.filter((a) => !a.publishedAtUtc && a.dateOnly);
    const unknown = list.filter((a) => !a.publishedAtUtc && !a.dateOnly);
    const t = (a: ArticleDTO) => new Date(a.publishedAtUtc as string).getTime();
    timed.sort((a, b) =>
      sortMode === 'oldest'
        ? t(a) - t(b)
        : sortMode === 'relevance'
          ? b.relevanceScore - a.relevanceScore || t(b) - t(a)
          : t(b) - t(a),
    );
    dayOnly.sort((a, b) =>
      sortMode === 'oldest'
        ? a.dateOnly!.localeCompare(b.dateOnly!)
        : sortMode === 'relevance'
          ? b.relevanceScore - a.relevanceScore || b.dateOnly!.localeCompare(a.dateOnly!)
          : b.dateOnly!.localeCompare(a.dateOnly!),
    );
    if (sortMode === 'relevance') unknown.sort((a, b) => b.relevanceScore - a.relevanceScore);
    // اخبار بدون ساعت دقیق بعد از اخبار دقیق (القای دقت زمانی نادرست ممنوع)
    return sortMode === 'oldest' ? [...unknown, ...dayOnly, ...timed] : [...timed, ...dayOnly, ...unknown];
  }, [search.articles, sortMode]);

  // آخرین خبر یافت‌شده — جدیدترین خبر با زمان انتشار معتبر تأییدشده
  const latest = useMemo(() => {
    const verified = search.articles
      .filter((a) => a.publishedAtUtc && a.datePrecision !== 'day')
      .sort((a, b) => new Date(b.publishedAtUtc!).getTime() - new Date(a.publishedAtUtc!).getTime());
    if (verified.length > 0) return verified[0];
    const dayOnly = search.articles
      .filter((a) => a.dateOnly)
      .sort((a, b) => b.dateOnly!.localeCompare(a.dateOnly!));
    return dayOnly[0] ?? null;
  }, [search.articles]);

  const statusList = useMemo(() => {
    const order = allSources.map((s) => s.id);
    return Object.values(search.statuses)
      .filter((s) => order.includes(s.id))
      .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }, [search.statuses, allSources]);

  const logos = useMemo(() => Object.fromEntries(allSources.map((s) => [s.id, s.logo])), [allSources]);

  const saveArticle = async (article: ArticleDTO) => {
    if (savedFingerprints.has(article.fingerprint)) {
      toast.info('این خبر قبلاً ذخیره شده است');
      return;
    }
    const res = await fetch('/api/saved', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fingerprint: article.fingerprint }),
    });
    if (res.ok) {
      toast.success('خبر ذخیره شد');
      loadSavedCount();
    } else {
      toast.error('ذخیره ناموفق بود');
    }
  };

  const exportUrl = (format: string) =>
    search.jobId ? `/api/export?jobId=${search.jobId}&format=${format}&sort=${sortMode}` : '#';

  return (
    <div className="flex min-h-screen flex-col">
      <HeaderBar
        onOpenHistory={() => setHistoryOpen(true)}
        onOpenSaved={() => setSavedOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenMonitor={() => setMonitorOpen(true)}
        onOpenCoverage={() => setCoverageOpen(true)}
        onOpenTelegram={() => setTelegramOpen(true)}
        onOpenAi={() => setAiOpen(true)}
        onOpenEditorial={() => setEditorialOpen(true)}
        onOpenSources={() => setSourcesOpen(true)}
        savedCount={savedCount}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-3 px-4 py-4">
        <SearchPanel
          value={panel}
          onChange={setPanel}
          selectedSources={allSources.filter((s) => selectedSources.includes(s.id))}
          running={search.running}
          onSearch={onSearch}
          onRefresh={onRefresh}
          onStop={onStop}
          hasResults={search.articles.length > 0}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <SourceFilter sources={allSources} selected={selectedSources} onChange={setSelectedSources} disabled={search.running} />
          <div className="flex items-center gap-2">
            {search.running && (
              <span className="flex items-center gap-1.5 text-[12px] text-amber-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> جست‌وجوی زنده فعال است
              </span>
            )}
            <Select value={sortMode} onValueChange={(v) => setSortMode(v as typeof sortMode)}>
              <SelectTrigger className="h-8 w-[150px] bg-card text-[12px]" aria-label="حالت مرتب‌سازی">
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir="rtl">
                <SelectItem value="newest">جدیدترین اخبار</SelectItem>
                <SelectItem value="oldest">قدیمی‌ترین اخبار</SelectItem>
                <SelectItem value="relevance">مرتبط‌ترین اخبار</SelectItem>
              </SelectContent>
            </Select>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]" disabled={!search.jobId || search.articles.length === 0}>
                  <Download className="h-3.5 w-3.5" /> خروجی
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent dir="rtl">
                <DropdownMenuItem asChild>
                  <a href={exportUrl('xlsx')} download><FileSpreadsheet className="ml-2 h-3.5 w-3.5" /> Excel</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={exportUrl('csv')} download><Download className="ml-2 h-3.5 w-3.5" /> CSV</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={exportUrl('json')} download><FileJson className="ml-2 h-3.5 w-3.5" /> JSON</a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {search.error && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-[13px] text-destructive" role="alert">
            {search.error}
          </div>
        )}

        <SourceStatusStrip statuses={statusList} logos={logos} />
        <ResultsSummary summary={search.summary} running={search.running} />
        <LatestNewsCard article={latest} now={now} lastSearchAt={lastSearchAt} />

        <NewsList
          articles={sorted}
          running={search.running}
          sortMode={sortMode}
          savedFingerprints={savedFingerprints}
          onSave={saveArticle}
          now={now}
        />
      </main>

      <footer className="mt-auto border-t bg-muted/40 py-4">
        <div className="mx-auto max-w-7xl px-4 text-center text-[11px] leading-5 text-muted-foreground">
          <p>
            سامانه رصد اخبار — بر پایه موتور جست‌وجوی متن‌باز SearXNG (خودمیزبان) | جست‌وجو در ۱۹ رسانه منتخب | همه تاریخ‌ها به وقت
            تهران و تقویم شمسی
          </p>
          <p>
            صرفاً اخبار عمومی و رایگان نمایش داده می‌شوند؛ نتایج خارج از دامنه‌های مجاز در Backend رد می‌شوند. هیچ وابستگی به
            API پولی وجود ندارد.
          </p>
        </div>
      </footer>

      <HistoryDialog
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        onReplay={(fa, en) => {
          setHistoryOpen(false);
          setPanel((p) => ({ ...p, faKeyword: fa, enKeyword: en }));
          setTimeout(() => doSearch({ faKeyword: fa, enKeyword: en }), 50);
        }}
      />
      <SavedDialog open={savedOpen} onOpenChange={setSavedOpen} savedCount={savedCount} onChanged={loadSavedCount} />
      <MonitorDialog open={monitorOpen} onOpenChange={setMonitorOpen} />
      <CommodityCoverageDialog open={coverageOpen} onOpenChange={setCoverageOpen} />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <TelegramDialog open={telegramOpen} onOpenChange={setTelegramOpen} />
      <AiDialog open={aiOpen} onOpenChange={setAiOpen} />
      <EditorialQueueDialog open={editorialOpen} onOpenChange={setEditorialOpen} />
      <SourceDialog
        open={sourcesOpen}
        onOpenChange={setSourcesOpen}
        onChanged={() => {
          fetch('/api/sources')
            .then((r) => r.json())
            .then((d) => {
              const rows: SourceRow[] = d.sources ?? [];
              setAllSources(rows);
              setSelectedSources((prev) => prev.filter((id) => rows.some((r) => r.id === id && r.enabled)));
            })
            .catch(() => {});
        }}
      />
    </div>
  );
}
