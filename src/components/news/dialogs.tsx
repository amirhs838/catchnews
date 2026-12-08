'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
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
  Pencil,
  Save,
  ChevronDown,
  RefreshCw,
  ListChecks,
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
// پایش خودکار کلمات کلیدی — نسخه ۳
// افزودن + مشاهده کامل محتوای هر پایش + ویرایش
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
  anySite: boolean;
  telegramSend: boolean;
  threadId: number | null;
  baselineDone: boolean;
  active: boolean;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastResult: MonitorLastResult | null;
}

const INTERVAL_PRESETS = [1, 3, 5, 10, 15, 30, 60];
const MONITOR_RANGES = TIME_RANGES.filter((r) => r.id !== 'custom');

const tehranTimeFmt = new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hour12: false });

interface MonitorFormState {
  name: string;
  fa: string;
  en: string;
  faSyn: string;
  enSyn: string;
  exclude: string;
  timeRange: string;
  intervalStr: string;
  anySite: boolean;
  telegramSend: boolean;
  threadId: string;
}

const EMPTY_MONITOR_FORM: MonitorFormState = {
  name: '',
  fa: '',
  en: '',
  faSyn: '',
  enSyn: '',
  exclude: '',
  timeRange: 'h24',
  intervalStr: '15',
  anySite: false,
  telegramSend: true,
  threadId: '',
};

function itemToForm(m: MonitorItem): MonitorFormState {
  const rangeOk = MONITOR_RANGES.some((r) => r.id === m.timeRange);
  return {
    name: m.name ?? '',
    fa: m.faKeyword ?? '',
    en: m.enKeyword ?? '',
    faSyn: m.faSynonyms ?? '',
    enSyn: m.enSynonyms ?? '',
    exclude: m.exclude ?? '',
    timeRange: rangeOk ? m.timeRange : 'h24',
    intervalStr: String(m.intervalMin),
    anySite: m.anySite === true,
    telegramSend: m.telegramSend,
    threadId: m.threadId != null ? String(m.threadId) : '',
  };
}

function formToPayload(f: MonitorFormState) {
  const iv = Math.max(1, Math.min(1440, Math.floor(Number(f.intervalStr) || 15)));
  return {
    name: f.name,
    faKeyword: f.fa,
    enKeyword: f.en,
    faSynonyms: f.faSyn,
    enSynonyms: f.enSyn,
    exclude: f.exclude,
    timeRange: f.timeRange,
    intervalMin: iv,
    anySite: f.anySite,
    telegramSend: f.telegramSend,
    threadId: f.threadId.trim() === '' ? null : f.threadId.trim(),
  };
}

/** فیلدهای مشترک فرم افزودن و ویرایش پایش */
function MonitorFields({ value, onChange }: { value: MonitorFormState; onChange: (p: Partial<MonitorFormState>) => void }) {
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const ivNum = Math.floor(Number(value.intervalStr) || 0);
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor={id('name')} className="text-[12px]">نام موضوع (اختیاری)</Label>
        <Input
          id={id('name')}
          value={value.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="مثال: بازار نفت و تحریم‌ها"
          className="h-9 bg-background"
        />
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={id('fa')} className="text-[12px]">کلمه کلیدی فارسی</Label>
          <Input
            id={id('fa')}
            dir="rtl"
            value={value.fa}
            onChange={(e) => onChange({ fa: e.target.value })}
            placeholder="مثال: پتروشیمی"
            className="h-9 bg-background"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={id('en')} className="text-[12px]">کلمه کلیدی انگلیسی</Label>
          <Input
            id={id('en')}
            dir="ltr"
            value={value.en}
            onChange={(e) => onChange({ en: e.target.value })}
            placeholder="LNG"
            className="h-9 bg-background text-left"
          />
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={id('faSyn')} className="text-[12px]">مترادف‌های فارسی</Label>
          <Textarea
            id={id('faSyn')}
            dir="rtl"
            rows={2}
            value={value.faSyn}
            onChange={(e) => onChange({ faSyn: e.target.value })}
            placeholder="با ویرگول جدا کنید"
            className="min-h-16 resize-y bg-background text-[13px] leading-5"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={id('enSyn')} className="text-[12px]">مترادف‌های انگلیسی</Label>
          <Textarea
            id={id('enSyn')}
            dir="ltr"
            rows={2}
            value={value.enSyn}
            onChange={(e) => onChange({ enSyn: e.target.value })}
            placeholder="comma, separated"
            className="min-h-16 resize-y bg-background text-left text-[13px] leading-5"
          />
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor={id('exclude')} className="text-[12px]">کلمات مستثنی</Label>
          <Input
            id={id('exclude')}
            value={value.exclude}
            onChange={(e) => onChange({ exclude: e.target.value })}
            placeholder="با ویرگول جدا کنید"
            className="h-9 bg-background"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={id('range')} className="text-[12px]">بازه زمانی جست‌وجو</Label>
          <Select value={value.timeRange} onValueChange={(v) => onChange({ timeRange: v })}>
            <SelectTrigger id={id('range')} className="h-9 w-full bg-background" aria-label="بازه زمانی جست‌وجو">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl" className="max-h-72">
              {MONITOR_RANGES.map((r) => (
                <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-[12px]">فاصله زمانی بررسی</Label>
        <div className="flex flex-wrap items-center gap-1.5">
          {INTERVAL_PRESETS.map((v) => {
            const on = value.intervalStr.trim() === String(v);
            return (
              <button
                key={v}
                type="button"
                onClick={() => onChange({ intervalStr: String(v) })}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-muted'
                }`}
                aria-pressed={on}
              >
                {faNum(v)} دقیقه
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 pt-0.5">
          <Label htmlFor={id('interval')} className="shrink-0 text-[11px] text-muted-foreground">فاصله دستی (دقیقه):</Label>
          <Input
            id={id('interval')}
            type="number"
            min={1}
            max={1440}
            inputMode="numeric"
            value={value.intervalStr}
            onChange={(e) => onChange({ intervalStr: e.target.value.replace(/[^\d]/g, '') })}
            placeholder="۱ تا ۱۴۴۰"
            className="h-8 w-28 bg-background"
          />
          {ivNum >= 1 && ivNum <= 1440 && <span className="text-[11px] text-muted-foreground">— هر {faNum(ivNum)} دقیقه یک‌بار</span>}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2">
        <div className="space-y-0.5">
          <Label htmlFor={id('anySite')} className="text-[12px]">جست‌وجو در تمام سایت‌ها</Label>
          <p className="text-[11px] leading-4 text-muted-foreground">
            علاوه بر سایت‌های انتخاب‌شده، هر سایتی که موتور جست‌وجو پیدا کند هم بررسی و اخبارش ارسال می‌شود
          </p>
        </div>
        <Switch id={id('anySite')} checked={value.anySite} onCheckedChange={(v) => onChange({ anySite: v })} aria-label="جست‌وجو در تمام سایت‌ها" />
      </div>

      <div className="flex items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2">
        <div className="space-y-0.5">
          <Label htmlFor={id('tg')} className="text-[12px]">ارسال به تلگرام</Label>
          <p className="text-[11px] leading-4 text-muted-foreground">اخبار تازه پس از ثبت، به گروه مقصد ارسال می‌شود</p>
        </div>
        <Switch id={id('tg')} checked={value.telegramSend} onCheckedChange={(v) => onChange({ telegramSend: v })} aria-label="ارسال به تلگرام" />
      </div>

      {value.telegramSend && (
        <div className="space-y-1">
          <Label htmlFor={id('thread')} className="text-[12px]">Thread ID تلگرام (اختیاری)</Label>
          <Input
            id={id('thread')}
            dir="ltr"
            inputMode="numeric"
            value={value.threadId}
            onChange={(e) => onChange({ threadId: e.target.value.replace(/[^\d]/g, '') })}
            placeholder="مثال: 12"
            className="h-9 bg-background text-left"
          />
        </div>
      )}
    </div>
  );
}

// ─── کارت هر پایش: نمایش کامل + ویرایش درجا ───
interface MonitorCardProps {
  m: MonitorItem;
  editing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSaved: () => void;
  onToggle: () => void;
  onRun: () => void;
  onReset: () => void;
  onDelete: () => void;
  running: boolean;
}

function MonitorCard({ m, editing, onEdit, onCancelEdit, onSaved, onToggle, onRun, onReset, onDelete, running }: MonitorCardProps) {
  const [form, setForm] = useState<MonitorFormState>(() => itemToForm(m));
  const [saving, setSaving] = useState(false);
  const mRef = useRef(m);
  useEffect(() => {
    mRef.current = m;
  }, [m]);
  const patch = (p: Partial<MonitorFormState>) => setForm((f) => ({ ...f, ...p }));

  // با ورود به حالت ویرایش، فرم از داده فعلی آیتم پر می‌شود (به‌روزرسانی دوره‌ای فهرست فرم را خراب نمی‌کند)
  useEffect(() => {
    if (editing) setForm(itemToForm(mRef.current));
  }, [editing]);

  const save = async () => {
    if (!form.fa.trim() && !form.en.trim()) {
      toast.error('حداقل یک کلمه کلیدی وارد کنید');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/monitor', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: m.id, ...formToPayload(form) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success('تغییرات پایش ذخیره شد');
        onSaved();
      } else {
        toast.error(data.error || 'خطا در ذخیره تغییرات');
      }
    } catch {
      toast.error('خطا در ذخیره تغییرات');
    }
    setSaving(false);
  };

  const rangeLabel = MONITOR_RANGES.find((r) => r.id === m.timeRange)?.label ?? m.timeRange;
  const title = m.name || m.faKeyword || m.enKeyword || `پایش شماره ${faNum(m.id)}`;
  const hasDetails = !!(m.faSynonyms || m.enSynonyms || m.exclude);

  if (editing) {
    return (
      <div className="rounded-xl border-2 border-primary/60 bg-primary/[0.02] p-3 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-1.5 border-b pb-2">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold">
            <Pencil className="h-3.5 w-3.5 text-primary" aria-hidden />
            ویرایش «{title}»
          </p>
          <p className="text-[10px] text-muted-foreground">محتوای فعلی بارگذاری شده — پس از ذخیره روی بررسی‌های بعدی اعمال می‌شود</p>
        </div>
        <MonitorFields value={form} onChange={patch} />
        <div className="mt-3 flex items-center justify-end gap-2 border-t pt-2.5">
          <Button size="sm" onClick={save} disabled={saving} className="h-8 gap-1.5">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? 'در حال ذخیره…' : 'ذخیره تغییرات'}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancelEdit} disabled={saving} className="h-8">
            انصراف
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border bg-card p-3 transition-colors hover:border-primary/30">
      {/* عنوان و کلید فعال/غیرفعال */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words text-[13px] font-semibold leading-5">{title}</p>
          <p className="mt-0.5 break-words text-[11px] leading-5 text-muted-foreground">
            {m.faKeyword && <span>فارسی: «{m.faKeyword}»</span>}
            {m.faKeyword && m.enKeyword && <span> • </span>}
            {m.enKeyword && <span dir="ltr">EN: {m.enKeyword}</span>}
          </p>
        </div>
        <Switch checked={m.active} onCheckedChange={onToggle} aria-label="فعال/غیرفعال" />
      </div>

      {/* نشان‌ها */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="text-[10px]">هر {faNum(m.intervalMin)} دقیقه</Badge>
        {m.anySite && <Badge variant="secondary" className="text-[10px]">تمام سایت‌ها</Badge>}
        {m.telegramSend && <Badge variant="secondary" className="text-[10px]">تلگرام</Badge>}
        {m.telegramSend && m.threadId != null && (
          <Badge variant="secondary" className="text-[10px]"><span dir="ltr">Thread {m.threadId}</span></Badge>
        )}
        {m.baselineDone ? (
          <Badge variant="secondary" className="text-[10px]">پایه ثبت شد</Badge>
        ) : (
          <Badge variant="outline" className="border-amber-400 text-[10px] text-amber-700">در انتظار ثبت پایه</Badge>
        )}
        {!m.active && <Badge variant="destructive" className="text-[10px]">غیرفعال</Badge>}
      </div>

      {/* محتوای ذخیره‌شده: مترادف‌ها و کلمات مستثنی */}
      {hasDetails && (
        <div className="mt-2 space-y-1 rounded-lg bg-muted/40 px-2.5 py-2">
          {m.faSynonyms && (
            <p className="break-words text-[11px] leading-5">
              <span className="font-medium text-muted-foreground">مترادف فارسی: </span>
              <span dir="auto">{m.faSynonyms}</span>
            </p>
          )}
          {m.enSynonyms && (
            <p dir="ltr" className="break-words text-left text-[11px] leading-5">
              <span className="font-medium text-muted-foreground">EN synonyms: </span>
              {m.enSynonyms}
            </p>
          )}
          {m.exclude && (
            <p className="break-words text-[11px] leading-5">
              <span className="font-medium text-amber-700">مستثنی: </span>
              {m.exclude}
            </p>
          )}
        </div>
      )}

      {/* وضعیت و زمان‌بندی */}
      <div className="mt-2 grid gap-x-4 gap-y-0.5 text-[11px] leading-5 text-muted-foreground sm:grid-cols-2">
        <span>بازه جست‌وجو: {rangeLabel}</span>
        <span>{m.lastRunAt ? <>آخرین بررسی: <span dir="ltr">{tehranTimeFmt.format(new Date(m.lastRunAt))}</span></> : 'هنوز بررسی نشده'}</span>
        {m.nextRunAt && <span>بررسی بعدی: <span dir="ltr">{tehranTimeFmt.format(new Date(m.nextRunAt))}</span></span>}
        {m.lastResult && (
          <span>
            نتیجه آخر: {faNum(m.lastResult.matchedCount)} منطبق • {faNum(m.lastResult.newCount)} جدید • {faNum(m.lastResult.sentCount)} ارسال‌شده
          </span>
        )}
      </div>

      {/* عملیات */}
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t pt-2">
        <Button variant="outline" size="sm" className="h-7 gap-1 px-2.5 text-[11px]" onClick={onEdit} aria-label={`ویرایش ${title}`}>
          <Pencil className="h-3 w-3" /> ویرایش
        </Button>
        <Button variant="outline" size="sm" className="h-7 gap-1 px-2.5 text-[11px]" disabled={running} onClick={onRun}>
          <Play className="h-3 w-3" /> {running ? 'در حال اجرا…' : 'اجرای فوری'}
        </Button>
        <Button variant="ghost" size="sm" className="h-7 gap-1 px-2.5 text-[11px]" onClick={onReset}>
          <RotateCcw className="h-3 w-3" /> ریست پایه
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" className="mr-auto h-7 w-7 text-destructive hover:text-destructive" aria-label={`حذف ${title}`}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent dir="rtl">
            <AlertDialogHeader className="text-right">
              <AlertDialogTitle className="text-right">حذف پایش؟</AlertDialogTitle>
              <AlertDialogDescription className="text-right">
                «{title}» به‌همراه زمان‌بندی و پایه ثبت‌شده‌اش حذف می‌شود. این عمل بازگشت‌پذیر نیست.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>انصراف</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete} className="bg-destructive text-white hover:bg-destructive/90">
                حذف کن
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

// ─── دیالوگ اصلی پایش ───
export function MonitorDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [items, setItems] = useState<MonitorItem[]>([]);
  const [addOpen, setAddOpen] = useState(true);
  const [addForm, setAddForm] = useState<MonitorFormState>(EMPTY_MONITOR_FORM);
  const [busy, setBusy] = useState(false);
  const [runningId, setRunningId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);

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

  const patchAdd = (p: Partial<MonitorFormState>) => setAddForm((f) => ({ ...f, ...p }));

  const add = async () => {
    if (!addForm.fa.trim() && !addForm.en.trim()) {
      toast.error('حداقل یک کلمه کلیدی وارد کنید');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/monitor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formToPayload(addForm), sources: [] }),
      });
      if (res.ok) {
        setAddForm(EMPTY_MONITOR_FORM);
        toast.success('پایش فعال شد — اولین اجرا پایه را ثبت می‌کند');
        load();
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || 'خطا در ایجاد پایش');
      }
    } catch {
      toast.error('خطا در ایجاد پایش');
    }
    setBusy(false);
  };

  const toggle = async (m: MonitorItem) => {
    await fetch('/api/monitor', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: m.id, active: !m.active }),
    });
    toast.success(`پایش ${m.active ? 'غیرفعال' : 'فعال'} شد`);
    load();
  };

  const remove = async (id: number) => {
    await fetch(`/api/monitor?id=${id}`, { method: 'DELETE' });
    if (editingId === id) setEditingId(null);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-2rem)] gap-0 overflow-hidden p-0 sm:max-w-2xl lg:max-w-[860px]" dir="rtl">
        <div className="flex max-h-[92vh] flex-col">
          <DialogHeader className="space-y-1 border-b bg-muted/40 px-5 py-4 pr-12 text-right sm:text-right">
            <DialogTitle className="flex items-center gap-2 text-[15px]">
              <Radar className="h-4 w-4" /> پایش خودکار کلمات کلیدی
            </DialogTitle>
            <DialogDescription className="text-[12px] leading-5">
              جست‌وجوی دوره‌ای با فاصله دلخواه — اولین اجرا پایه را ثبت می‌کند و اخبار تازه به تلگرام ارسال و در صف تحریریه ثبت می‌شوند. محتوای هر پایش را می‌بینید و با دکمه «ویرایش» تغییر می‌دهید.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto news-scroll px-5 py-4">
            {/* افزودن پایش جدید */}
            <Collapsible open={addOpen} onOpenChange={setAddOpen} className="rounded-xl border bg-muted/20">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-1.5 text-[12px] font-medium" aria-expanded={addOpen}>
                    <Plus className="h-3.5 w-3.5" /> افزودن پایش جدید
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${addOpen ? 'rotate-180' : ''}`} aria-hidden />
                  </Button>
                </CollapsibleTrigger>
                <Button variant="outline" size="sm" className="h-8 gap-1.5 text-[11px]" onClick={runNow} disabled={busy}>
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} بررسی همین حالا
                </Button>
              </div>
              <CollapsibleContent>
                <div className="border-t px-3 py-3">
                  <MonitorFields value={addForm} onChange={patchAdd} />
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <Button onClick={add} disabled={busy} className="h-9 gap-1.5">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} افزودن پایش
                    </Button>
                    <Button variant="ghost" onClick={() => setAddForm(EMPTY_MONITOR_FORM)} disabled={busy} className="h-9">
                      پاک کردن فرم
                    </Button>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* فهرست پایش‌ها */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 px-0.5">
                <h3 className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
                  <ListChecks className="h-3.5 w-3.5" aria-hidden /> فهرست پایش‌ها
                  <Badge variant="secondary" className="text-[10px] font-semibold">{faNum(items.length)}</Badge>
                </h3>
                <p className="text-[10px] text-muted-foreground">برای دیدن جزئیات و تغییر، «ویرایش» را بزنید</p>
              </div>
              {items.length === 0 && (
                <div className="rounded-xl border border-dashed py-8 text-center text-[12px] text-muted-foreground">
                  هنوز کلمه کلیدی برای پایش ثبت نشده است — از بخش «افزودن پایش جدید» در بالا شروع کنید
                </div>
              )}
              {items.map((m) => (
                <MonitorCard
                  key={m.id}
                  m={m}
                  editing={editingId === m.id}
                  onEdit={() => setEditingId(m.id)}
                  onCancelEdit={() => setEditingId(null)}
                  onSaved={() => {
                    setEditingId(null);
                    load();
                  }}
                  onToggle={() => toggle(m)}
                  onRun={() => runOne(m)}
                  onReset={() => resetBaseline(m)}
                  onDelete={() => remove(m.id)}
                  running={runningId === m.id}
                />
              ))}
            </div>
          </div>
        </div>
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
