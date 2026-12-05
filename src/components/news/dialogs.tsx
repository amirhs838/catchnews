'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Trash2,
  Search,
  Bookmark,
  Radar,
  Plus,
  Play,
  RotateCcw,
  Activity,
  ShieldAlert,
  X,
  PackageSearch,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { faNum, formatDuration } from '@/lib/news/format-client';
import { TIME_RANGES } from '@/lib/news/timefilter';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ArticleDTO } from '@/lib/news/types';

// ─────────────────────────────────────────────
// تاریخچه جست‌وجو
// ─────────────────────────────────────────────
interface HistoryItem {
  id: string;
  faKeyword: string | null;
  enKeyword: string | null;
  timeRange: string;
  mode: string;
  status: string;
  resultCount: number;
  durationMs: number | null;
  startedAt: string;
}

export function HistoryDialog({ open, onOpenChange, onReplay }: { open: boolean; onOpenChange: (v: boolean) => void; onReplay: (fa: string, en: string) => void }) {
  const [items, setItems] = useState<HistoryItem[]>([]);

  const load = useCallback(() => {
    if (!open) return;
    fetch('/api/history?limit=60')
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (id: string) => {
    await fetch(`/api/history?id=${id}`, { method: 'DELETE' });
    setItems((prev) => prev.filter((i) => i.id !== id));
    toast.success('از تاریخچه حذف شد');
  };

  const clearAll = async () => {
    await fetch('/api/history?id=all', { method: 'DELETE' });
    setItems([]);
    toast.success('تاریخچه پاک شد');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]"><Search className="h-4 w-4" /> تاریخچه جست‌وجو</DialogTitle>
          <DialogDescription className="text-[12px]">آخرین جست‌وجوهای انجام‌شده در سامانه</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-96 news-scroll -mx-1">
          <div className="space-y-1.5 px-1">
            {items.length === 0 && <p className="py-8 text-center text-[13px] text-muted-foreground">تاریخچه خالی است</p>}
            {items.map((it) => (
              <div key={it.id} className="flex items-center gap-2 rounded-lg border px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">
                    {it.faKeyword || it.enKeyword || '—'}
                    {it.faKeyword && it.enKeyword && <span className="text-muted-foreground"> / <span dir="ltr">{it.enKeyword}</span></span>}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {faNum(it.resultCount)} نتیجه • {TIME_RANGES.find((r) => r.id === it.timeRange)?.label ?? it.timeRange} • {it.mode === 'deep' ? 'عمیق' : 'سریع'}
                    {it.durationMs ? ` • ${formatDuration(it.durationMs)}` : ''}
                  </p>
                </div>
                <Badge variant={it.status === 'done' ? 'secondary' : it.status === 'running' ? 'default' : 'destructive'} className="text-[9px]">
                  {it.status === 'done' ? 'موفق' : it.status === 'running' ? 'در حال اجرا' : it.status === 'stopped' ? 'متوقف' : 'خطا'}
                </Badge>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(it.id)} aria-label="حذف">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </ScrollArea>
        {items.length > 0 && (
          <Button variant="outline" size="sm" className="gap-1.5" onClick={clearAll}>
            <Trash2 className="h-3.5 w-3.5" /> پاک‌سازی کل تاریخچه
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────
// اخبار ذخیره‌شده
// ─────────────────────────────────────────────
interface SavedItem extends ArticleDTO {
  savedId: number;
  savedAt: string;
}

export function SavedDialog({ open, onOpenChange, savedCount, onChanged }: { open: boolean; onOpenChange: (v: boolean) => void; savedCount: number; onChanged: () => void }) {
  const [items, setItems] = useState<SavedItem[]>([]);

  const load = useCallback(() => {
    if (!open) return;
    fetch('/api/saved')
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (savedId: number) => {
    await fetch(`/api/saved?id=${savedId}`, { method: 'DELETE' });
    setItems((prev) => prev.filter((i) => i.savedId !== savedId));
    onChanged();
    toast.success('از ذخیره‌شده‌ها حذف شد');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]"><Bookmark className="h-4 w-4" /> اخبار ذخیره‌شده</DialogTitle>
          <DialogDescription className="text-[12px]">اخباری که برای مرور بعدی نگه داشته‌اید</DialogDescription>
        </DialogHeader>
        <ScrollArea className="max-h-[60vh] news-scroll -mx-1">
          <div className="space-y-1.5 px-1">
            {items.length === 0 && <p className="py-8 text-center text-[13px] text-muted-foreground">هیچ خبری ذخیره نشده است</p>}
            {items.map((it) => (
              <div key={it.savedId} className="rounded-lg border px-3 py-2">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <a href={it.url} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium leading-5 hover:text-primary">
                      {it.titleOriginal}
                    </a>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {it.sourceName || it.sourceId} • {faNum(it.relevanceScore)} امتیاز ارتباط
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(it.savedId)} aria-label="حذف از ذخیره‌شده‌ها">
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────
// پایش خودکار کلمات کلیدی — نسخه ۲
// فاصله زمانی بررسی با انتخاب دستی کاربر تعیین می‌شود
// ─────────────────────────────────────────────
interface MonitorLastResult {
  ranAt: string;
  newsCount: number;
  validCount: number;
  matchedCount: number;
  newCount: number;
  sentCount: number;
  baseline: boolean;
}

interface MonitorItem {
  id: number;
  name: string;
  faKeyword: string | null;
  enKeyword: string | null;
  faSynonyms: string;
  enSynonyms: string;
  exclude: string;
  timeRange: string;
  intervalMin: number;
  telegramSend: boolean;
  threadId: number | null;
  baselineDone: boolean;
  active: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastResult: MonitorLastResult | null;
}

const INTERVAL_PRESETS = [1, 3, 5, 10, 15, 30, 60];

const tehranTimeFmt = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hour12: false });

export function MonitorDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [items, setItems] = useState<MonitorItem[]>([]);
  const [name, setName] = useState('');
  const [fa, setFa] = useState('');
  const [en, setEn] = useState('');
  const [faSyn, setFaSyn] = useState('');
  const [enSyn, setEnSyn] = useState('');
  const [exclude, setExclude] = useState('');
  const [timeRange, setTimeRange] = useState('h24');
  const [intervalStr, setIntervalStr] = useState('15');
  const [telegramSend, setTelegramSend] = useState(true);
  const [threadId, setThreadId] = useState('');
  const [busy, setBusy] = useState(false);
  const [runningId, setRunningId] = useState<number | null>(null);

  const load = useCallback(() => {
    if (!open) return;
    fetch('/api/monitor')
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const add = async () => {
    if (!fa.trim() && !en.trim()) {
      toast.error('حداقل یک کلمه کلیدی وارد کنید');
      return;
    }
    const iv = Math.max(1, Math.min(1440, Math.floor(Number(intervalStr) || 15)));
    setBusy(true);
    const res = await fetch('/api/monitor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        faKeyword: fa,
        enKeyword: en,
        faSynonyms: faSyn,
        enSynonyms: enSyn,
        exclude,
        timeRange,
        sources: [],
        intervalMin: iv,
        telegramSend,
        threadId: threadId.trim() === '' ? null : threadId,
      }),
    });
    setBusy(false);
    if (res.ok) {
      setName('');
      setFa('');
      setEn('');
      setFaSyn('');
      setEnSyn('');
      setExclude('');
      setTimeRange('h24');
      setIntervalStr('15');
      setTelegramSend(true);
      setThreadId('');
      toast.success('پایش فعال شد');
      load();
    } else {
      toast.error('خطا در ایجاد پایش');
    }
  };

  const toggle = async (m: MonitorItem) => {
    await fetch('/api/monitor', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: m.id, active: !m.active }),
    });
    load();
  };

  const remove = async (id: number) => {
    await fetch(`/api/monitor?id=${id}`, { method: 'DELETE' });
    load();
    toast.success('پایش حذف شد');
  };

  const runOne = async (m: MonitorItem) => {
    setRunningId(m.id);
    try {
      const res = await fetch('/api/monitor/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: m.id }),
      });
      const data = await res.json();
      const r = data.results?.[0];
      if (r?.baseline) {
        toast.success('پایه ثبت شد — از این پس فقط اخبار تازه ارسال می‌شوند');
      } else if (r && typeof r.newCount === 'number') {
        toast.success(`اجرای فوری انجام شد — ${faNum(r.newCount)} خبر جدید، ${faNum(r.sentCount ?? 0)} ارسال‌شده`);
      } else if (data.error || r?.error) {
        toast.error(data.error || r?.error || 'خطا در اجرای پایش');
      } else {
        toast.info('پایش اجرا شد');
      }
      load();
    } catch {
      toast.error('خطا در اجرای پایش');
    }
    setRunningId(null);
  };

  const resetBaseline = async (m: MonitorItem) => {
    await fetch('/api/monitor', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: m.id, resetBaseline: true }),
    });
    toast.success('پایه بازنشانی شد — اجرای بعدی همه اخبار بازه را به‌عنوان پایه ثبت می‌کند');
    load();
  };

  const runNow = async () => {
    setBusy(true);
    toast.info('بررسی پایش‌ها آغاز شد…');
    try {
      const res = await fetch('/api/monitor/run', { method: 'POST' });
      const data = await res.json();
      if (data.ran > 0) {
        toast.success(`بررسی انجام شد — ${faNum(data.results?.reduce((s: number, r: { newCount: number }) => s + r.newCount, 0) ?? 0)} خبر جدید`);
      } else {
        toast.info('هیچ پایشی برای بررسی دوره‌ای فرا نرسید');
      }
      load();
    } catch {
      toast.error('خطا در اجرای پایش');
    }
    setBusy(false);
  };

  const presetSelected = (v: number) => intervalStr.trim() === String(v);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]"><Radar className="h-4 w-4" /> پایش خودکار کلمات کلیدی</DialogTitle>
          <DialogDescription className="text-[12px]">
            جست‌وجوی دوره‌ای با فاصله دستی — اولین اجرا پایه را ثبت می‌کند و اخبار تازه به تلگرام ارسال و در صف تحریریه ثبت می‌شوند
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div className="space-y-1">
            <Label htmlFor="mon-name" className="text-[12px]">نام موضوع</Label>
            <Input id="mon-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: بازار نفت و تحریم‌ها" className="h-9 bg-background" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="mon-fa" className="text-[12px]">کلمه کلیدی فارسی</Label>
              <Input id="mon-fa" value={fa} onChange={(e) => setFa(e.target.value)} placeholder="مثال: پتروشیمی" className="h-9 bg-background" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mon-en" className="text-[12px]">کلمه کلیدی انگلیسی</Label>
              <Input id="mon-en" dir="ltr" value={en} onChange={(e) => setEn(e.target.value)} placeholder="LNG" className="h-9 bg-background text-left" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="mon-fasyn" className="text-[12px]">مترادف‌های فارسی</Label>
              <Input id="mon-fasyn" value={faSyn} onChange={(e) => setFaSyn(e.target.value)} placeholder="با ویرگول جدا کنید" className="h-9 bg-background" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mon-ensyn" className="text-[12px]">مترادف‌های انگلیسی</Label>
              <Input id="mon-ensyn" dir="ltr" value={enSyn} onChange={(e) => setEnSyn(e.target.value)} placeholder="comma, separated" className="h-9 bg-background text-left" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="mon-exclude" className="text-[12px]">کلمات مستثنی</Label>
              <Input id="mon-exclude" value={exclude} onChange={(e) => setExclude(e.target.value)} placeholder="با ویرگول جدا کنید" className="h-9 bg-background" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="mon-range" className="text-[12px]">بازه زمانی جست‌وجو</Label>
              <select
                id="mon-range"
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="h-9 w-full rounded-md border bg-background px-2 text-[13px]"
              >
                {TIME_RANGES.filter((r) => r.id !== 'custom').map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[12px]">فاصله زمانی بررسی</Label>
            <div className="flex flex-wrap items-center gap-1.5">
              {INTERVAL_PRESETS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setIntervalStr(String(v))}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                    presetSelected(v) ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-muted'
                  }`}
                  aria-pressed={presetSelected(v)}
                >
                  {faNum(v)} دقیقه
                </button>
              ))}
            </div>
            <div className="space-y-1">
              <Label htmlFor="mon-interval" className="text-[12px]">فاصله دستی (دقیقه)</Label>
              <Input
                id="mon-interval"
                type="number"
                min={1}
                max={1440}
                value={intervalStr}
                onChange={(e) => setIntervalStr(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="۱ تا ۱۴۴۰"
                className="h-9 w-32 bg-background"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2">
            <div className="space-y-0.5">
              <Label htmlFor="mon-tg" className="text-[12px]">ارسال به تلگرام</Label>
              <p className="text-[10px] text-muted-foreground">اخبار تازه پس از ثبت، به گروه مقصد ارسال می‌شود</p>
            </div>
            <Switch id="mon-tg" checked={telegramSend} onCheckedChange={setTelegramSend} aria-label="ارسال به تلگرام" />
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <Label htmlFor="mon-thread" className="text-[12px]">Thread ID تلگرام (اختیاری)</Label>
              <Input
                id="mon-thread"
                dir="ltr"
                inputMode="numeric"
                value={threadId}
                onChange={(e) => setThreadId(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="مثال: 12"
                className="h-9 bg-background text-left"
              />
            </div>
            <Button onClick={add} disabled={busy} className="h-9 gap-1.5">
              <Plus className="h-3.5 w-3.5" /> افزودن
            </Button>
            <Button variant="outline" onClick={runNow} disabled={busy} className="h-9">بررسی همین حالا</Button>
          </div>
        </div>

        <ScrollArea className="max-h-[60vh] news-scroll -mx-1">
          <div className="space-y-1.5 px-1">
            {items.length === 0 && <p className="py-6 text-center text-[12px] text-muted-foreground">هنوز کلمه کلیدی برای پایش ثبت نشده است</p>}
            {items.map((m) => (
              <div key={m.id} className="rounded-lg border px-3 py-2">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">
                      {m.name || m.faKeyword || m.enKeyword}
                      {m.faKeyword && m.enKeyword && <span className="text-muted-foreground"> / <span dir="ltr">{m.enKeyword}</span></span>}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <Badge variant="outline" className="text-[9px]">هر {faNum(m.intervalMin)} دقیقه</Badge>
                      {m.telegramSend && <Badge variant="secondary" className="text-[9px]">تلگرام</Badge>}
                      {m.baselineDone && <Badge variant="secondary" className="text-[9px]">پایه ثبت شد</Badge>}
                      {!m.active && <Badge variant="outline" className="text-[9px]">غیرفعال</Badge>}
                    </div>
                    <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                      {m.lastRunAt ? `آخرین بررسی: ساعت ${tehranTimeFmt.format(new Date(m.lastRunAt))}` : 'هنوز بررسی نشده'}
                      {m.nextRunAt ? ` • بررسی بعدی: ساعت ${tehranTimeFmt.format(new Date(m.nextRunAt))}` : ''}
                    </p>
                    {m.lastResult && (
                      <p className="text-[10px] leading-4 text-muted-foreground">
                        نتیجه: {faNum(m.lastResult.matchedCount)} منطبق • {faNum(m.lastResult.newCount)} جدید • {faNum(m.lastResult.sentCount)} ارسال‌شده
                      </p>
                    )}
                  </div>
                  <Switch checked={m.active} onCheckedChange={() => toggle(m)} aria-label="فعال/غیرفعال" />
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-[10px]" disabled={runningId === m.id} onClick={() => runOne(m)}>
                    <Play className="h-3 w-3" /> {runningId === m.id ? 'در حال اجرا…' : 'اجرای فوری'}
                  </Button>
                  <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[10px]" onClick={() => resetBaseline(m)}>
                    <RotateCcw className="h-3 w-3" /> ریست پایه
                  </Button>
                  <Button variant="ghost" size="icon" className="mr-auto h-7 w-7" onClick={() => remove(m.id)} aria-label="حذف پایش">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────
// پنل مدیریت (تنظیمات)
// ─────────────────────────────────────────────
interface AdminSourceRow {
  id: string;
  nameFa: string;
  nameEn: string;
  domain: string;
  language: string;
  category: string;
  logo: string;
  enabled: boolean;
  lastStatus: string | null;
}

export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [sources, setSources] = useState<AdminSourceRow[]>([]);
  const [engine, setEngine] = useState<{ ok: boolean; latencyMs: number; version?: string | null } | null>(null);
  const [rejected, setRejected] = useState<{ url: string; title: string | null; sourceId: string | null; reason: string }[]>([]);

  const load = useCallback(() => {
    if (!open) return;
    fetch('/api/sources')
      .then((r) => r.json())
      .then((d) => setSources(d.sources ?? []))
      .catch(() => {});
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setEngine(d))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleSource = async (s: AdminSourceRow) => {
    setSources((prev) => prev.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)));
    await fetch('/api/sources', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: s.id, enabled: !s.enabled }),
    });
    toast.success(`${s.nameFa} ${s.enabled ? 'غیرفعال' : 'فعال'} شد`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]"><Activity className="h-4 w-4" /> مدیریت و تنظیمات</DialogTitle>
          <DialogDescription className="text-[12px]">مدیریت رسانه‌ها، سلامت موتور جست‌وجو و گزارش پوشش</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2">
          <span className={`inline-block h-2 w-2 rounded-full ${engine?.ok ? 'bg-emerald-500' : 'bg-red-500'}`} aria-hidden />
          <div className="flex-1 text-[12px]">
            {engine?.ok
              ? `موتور SearXNG فعال است — پاسخ در ${faNum(engine.latencyMs)} میلی‌ثانیه${engine.version ? ` — نسخه ${engine.version.slice(0, 12)}` : ''}`
              : 'موتور SearXNG پاسخ نمی‌دهد — نتایج جدید دریافت نمی‌شود'}
          </div>
        </div>

        <Separator />
        <h3 className="text-[13px] font-semibold">مدیریت ۱۹ رسانه</h3>
        <ScrollArea className="max-h-72 news-scroll -mx-1">
          <div className="space-y-1 px-1">
            {sources.map((s) => (
              <div key={s.id} className="flex items-center gap-2.5 rounded-lg border px-3 py-1.5">
                <img src={s.logo} alt="" className="h-4 w-4 rounded-sm bg-muted object-contain" loading="lazy" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium leading-4">
                    {s.nameFa} <span className="text-[10px] font-normal text-muted-foreground" dir="ltr">{s.domain}</span>
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {s.language === 'fa' ? 'ایرانی' : 'بین‌المللی'} • {s.category === 'energy' ? 'انرژی' : s.category === 'economy' ? 'اقتصادی' : 'عمومی'}
                    {s.lastStatus ? ` • آخرین وضعیت: ${s.lastStatus}` : ''}
                  </p>
                </div>
                <Switch checked={s.enabled} onCheckedChange={() => toggleSource(s)} aria-label={`فعال/غیرفعال ${s.nameFa}`} />
              </div>
            ))}
          </div>
        </ScrollArea>

        <Separator />
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          <div className="text-[11px] leading-5 text-amber-800 dark:text-amber-300">
            <p className="font-semibold">سیاست دسترسی عمومی</p>
            <p>
              نتایج رسانه‌هایی که دسترسی عمومی رسمی آن‌ها تأیید نشده با نشان «وضعیت دسترسی نامشخص» و اخباری که متادیتای صفحه
              آن‌ها isAccessibleForFree=false گزارش کند پذیرفته نمی‌شوند. هر نتیجه‌ای خارج از دامنه‌های مجاز ۱۹ رسانه در Backend رد می‌شود.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────
// پوشش محصولات کالایی — دید تحریریه
// برای هر محصول/گرید: اخبار فارسی و انگلیسی + دلیل انتخاب (شاهد واقعی)
// ─────────────────────────────────────────────────────────────

interface CoverageEvidence {
  phrase: string;
  field: string;
  lang: string;
  weak: boolean;
  label: string;
  kind: string;
}

interface CoverageArticle {
  id: number;
  titleOriginal: string;
  sourceId: string;
  sourceDomain: string;
  language: string;
  url: string;
  publishedAtUtc: string | null;
  evidence: CoverageEvidence[];
}

interface CoverageItem {
  key: string;
  label: string;
  kind: string;
  familyKey: string;
  familyTitle: string;
  counts: { fa: number; en: number; total: number };
  lastAt: string | null;
  articles: CoverageArticle[];
}

export function CommodityCoverageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [items, setItems] = useState<CoverageItem[]>([]);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!open) return;
    fetch(`/api/monitor/products?days=${days}`)
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [open, days]);

  useEffect(() => {
    load();
  }, [load]);

  const withNews = items.filter((i) => i.counts.total > 0);
  const totalArticles = items.reduce((s, i) => s + i.counts.total, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <PackageSearch className="h-4 w-4" /> پوشش محصولات کالایی
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            برای هر محصول و گرید: خبرهای منتشرشده در رسانه‌های فارسی و انگلیسی، دلیل انتخاب (عبارت تطبیق‌خورده از تیتر/لید) و گرید مشخص
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-2">
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <SelectTrigger className="h-8 w-[170px] bg-background text-[12px]" aria-label="بازه زمانی پوشش">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="1">۲۴ ساعت گذشته</SelectItem>
              <SelectItem value="7">۷ روز گذشته</SelectItem>
              <SelectItem value="30">۳۰ روز گذشته</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <Badge variant="secondary" className="font-semibold">{faNum(withNews.length)} موضوع دارای خبر</Badge>
            <Badge variant="outline" className="font-semibold">{faNum(totalArticles)} نشانه برچسب</Badge>
          </div>
        </div>

        <ScrollArea className="max-h-96 overflow-y-auto rounded-lg border">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-[12px] text-muted-foreground">
              <Loader2 className="ml-2 h-4 w-4 animate-spin" /> در حال بارگذاری…
            </div>
          ) : withNews.length === 0 ? (
            <div className="py-10 text-center text-[12px] text-muted-foreground">
              هنوز خبری با برچسب کالایی ثبت نشده است — پس از اولین اجرای موفق پایش‌های کالاداده اینجا پر می‌شود
            </div>
          ) : (
            <div className="divide-y">
              {withNews.map((item) => (
                <div key={item.key}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-right hover:bg-muted/50"
                    onClick={() => setExpanded(expanded === item.key ? null : item.key)}
                    aria-expanded={expanded === item.key}
                  >
                    <span className="flex items-center gap-2">
                      <Badge variant={item.kind === 'grade' ? 'outline' : 'secondary'} className="text-[10px]">
                        {item.kind === 'grade' ? 'گرید' : 'محصول'}
                      </Badge>
                      <span className="text-[13px] font-medium">{item.label}</span>
                      <span className="text-[10px] text-muted-foreground">{item.familyTitle}</span>
                    </span>
                    <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>فارسی {faNum(item.counts.fa)}</span>
                      <span>انگلیسی {faNum(item.counts.en)}</span>
                    </span>
                  </button>
                  {expanded === item.key && (
                    <div className="space-y-2 bg-muted/20 px-3 py-2">
                      {item.articles.map((a) => (
                        <div key={a.id} className="rounded-md border bg-background p-2">
                          <a
                            href={a.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-[12px] font-medium leading-5 hover:text-primary"
                            dir="auto"
                          >
                            {a.titleOriginal}
                          </a>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                            <span>{a.sourceId}</span>
                            <span>{a.language === 'fa' ? 'فارسی' : 'انگلیسی'}</span>
                            {a.publishedAtUtc && <span>{new Date(a.publishedAtUtc).toLocaleDateString('fa-IR')}</span>}
                          </div>
                          <div className="mt-1.5 space-y-1">
                            {a.evidence.map((e, i) => (
                              <p key={i} className="text-[11px] leading-5 text-muted-foreground" dir="auto">
                                شاهد {e.field === 'title' ? 'تیتر' : 'لید'} ({e.lang === 'fa' ? 'فارسی' : 'انگلیسی'}): «{e.phrase}»
                                {e.weak && <span className="text-amber-600"> — نیازمند بررسی موضوع</span>}
                              </p>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
