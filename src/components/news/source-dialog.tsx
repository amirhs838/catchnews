'use client';

// ─────────────────────────────────────────────────────────────
// SourceDialog — مدیریت رسانه‌ها (افزودن / حذف / فعال‌سازی / تست)
// رسانه‌های پیش‌فرض فقط غیرفعال می‌شوند؛ رسانه‌های سفارشی حذف‌شدنی‌اند.
// هر رسانه بدون RSS هم جست‌وجو می‌شود (SearXNG + Bing News + news-sitemap).
// دکمه تست: پوشش هر رسانه با کلمات کلیدی پایش را جداگانه بررسی می‌کند.
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Loader2, RefreshCw, FlaskConical, Search, ChevronDown, ListChecks } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { faNum, relativeFa } from '@/lib/news/format-client';

interface SourceItem {
  id: string;
  nameFa: string;
  nameEn: string;
  domain: string;
  language: string;
  category: string;
  logo: string;
  enabled: boolean;
  custom: boolean;
  rssUrl: string | null;
  lastStatus: string | null;
  lastOkAt: string | null;
}

interface TestOutcome {
  status: 'done' | 'partial' | 'no_result' | 'limited' | 'error';
  accepted: number;
  raw: number;
  durationMs: number;
  error?: string;
  at: number;
}

const STATUS_LABEL: Record<string, string> = {
  done: 'سالم',
  partial: 'نیمه‌فعال',
  limited: 'دسترسی محدود',
  no_result: 'بدون نتیجه',
  error: 'خطا',
};

const STATUS_DOT: Record<string, string> = {
  done: 'bg-emerald-500',
  partial: 'bg-amber-500',
  limited: 'bg-orange-500',
  no_result: 'bg-zinc-400',
  error: 'bg-red-500',
};

const TEST_LABEL: Record<TestOutcome['status'], string> = {
  done: 'پوشش کامل',
  partial: 'پوشش ناقص',
  no_result: 'بدون نتیجه',
  limited: 'دسترسی محدود',
  error: 'خطا',
};

const TEST_CLASS: Record<TestOutcome['status'], string> = {
  done: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  partial: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  no_result: 'bg-zinc-500/15 text-zinc-600 border-zinc-500/30',
  limited: 'bg-orange-500/15 text-orange-700 border-orange-500/30',
  error: 'bg-red-500/15 text-red-700 border-red-500/30',
};

const CONCURRENCY = 3; // تست هم‌زمان حداکثر ۳ رسانه — فشار روی سرویس کنترل می‌شود

export function SourceDialog({ open, onOpenChange, onChanged }: { open: boolean; onOpenChange: (v: boolean) => void; onChanged?: () => void }) {
  const [items, setItems] = useState<SourceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | 'fa' | 'en'>('all');

  // تست پوشش
  const [testFa, setTestFa] = useState('');
  const [testEn, setTestEn] = useState('');
  const [outcomes, setOutcomes] = useState<Record<string, TestOutcome>>({});
  const [testingIds, setTestingIds] = useState<Set<string>>(new Set());
  const [testAll, setTestAll] = useState<{ running: boolean; done: number; total: number }>({ running: false, done: 0, total: 0 });

  // فرم افزودن
  const [fDomain, setFDomain] = useState('');
  const [fNameFa, setFNameFa] = useState('');
  const [fNameEn, setFNameEn] = useState('');
  const [fLanguage, setFLanguage] = useState('fa');
  const [fCategory, setFCategory] = useState('general');
  const [fRss, setFRss] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    fetch('/api/sources')
      .then((r) => r.json())
      .then((d) => setItems(d.sources ?? []))
      .catch(() => toast.error('خطا در دریافت فهرست رسانه‌ها'))
      .finally(() => setLoading(false));
  }, []);

  // کلمات کلیدی پایش فعال — پیش‌فرض دکمه تست (ادغام همه پایش‌های فعال)
  const loadTestKeywords = useCallback(() => {
    fetch('/api/monitor')
      .then((r) => r.json())
      .then((d) => {
        const active = (d.items ?? []).filter((m: { active: boolean }) => m.active);
        const fa = active.map((m: { faKeyword: string | null }) => m.faKeyword ?? '').find((k: string) => k.trim());
        const en = active.map((m: { enKeyword: string | null }) => m.enKeyword ?? '').find((k: string) => k.trim());
        if (fa) setTestFa((prev) => prev || fa);
        if (en) setTestEn((prev) => prev || en);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (open) {
      load();
      loadTestKeywords();
    }
  }, [open, load, loadTestKeywords]);

  const toggleEnabled = async (s: SourceItem, enabled: boolean) => {
    setBusyId(s.id);
    try {
      const res = await fetch('/api/sources', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: s.id, enabled }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'خطا');
      setItems((prev) => prev.map((x) => (x.id === s.id ? { ...x, enabled } : x)));
      toast.success(enabled ? `«${s.nameFa}» فعال شد` : `«${s.nameFa}» غیرفعال شد`);
      onChanged?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const removeSource = async (s: SourceItem) => {
    if (!s.custom) return;
    if (!confirm(`رسانه «${s.nameFa}» حذف شود؟`)) return;
    setBusyId(s.id);
    try {
      const res = await fetch(`/api/sources?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'خطا');
      setItems((prev) => prev.filter((x) => x.id !== s.id));
      toast.success(`«${s.nameFa}» حذف شد`);
      onChanged?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const addSource = async () => {
    if (!fDomain.trim()) {
      toast.error('دامنه الزامی است — مثال: bbc.com');
      return;
    }
    setAdding(true);
    try {
      const res = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          nameFa: fNameFa,
          nameEn: fNameEn,
          domain: fDomain,
          language: fLanguage,
          category: fCategory,
          rssUrl: fRss,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'خطا در افزودن');
      toast.success(`رسانه «${d.id}» اضافه شد`);
      setFDomain('');
      setFNameFa('');
      setFNameEn('');
      setFRss('');
      load();
      onChanged?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  // ── تست پوشش یک رسانه ──
  const runTestFor = useCallback(
    async (s: SourceItem): Promise<TestOutcome | null> => {
      if (!testFa.trim() && !testEn.trim()) {
        toast.error('کلمه کلیدی تست را وارد کنید');
        return null;
      }
      setTestingIds((prev) => new Set(prev).add(s.id));
      try {
        const res = await fetch('/api/sources/test', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: s.id, faKeyword: testFa, enKeyword: testEn }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'خطا در تست');
        const r = d.result;
        const outcome: TestOutcome = {
          status: r.status,
          accepted: r.acceptedCount ?? 0,
          raw: r.rawCount ?? 0,
          durationMs: r.durationMs ?? 0,
          error: r.errors?.[0],
          at: Date.now(),
        };
        setOutcomes((prev) => ({ ...prev, [s.id]: outcome }));
        // وضعیت نمایشی ردیف هم به‌روز می‌شود (API در دیتابیس ثبت کرده)
        setItems((prev) => prev.map((x) => (x.id === s.id ? { ...x, lastStatus: r.status, lastOkAt: r.status === 'done' || r.status === 'partial' ? new Date().toISOString() : x.lastOkAt } : x)));
        return outcome;
      } catch (e) {
        toast.error(`تست «${s.nameFa}» ناموفق: ${(e as Error).message}`);
        return null;
      } finally {
        setTestingIds((prev) => {
          const next = new Set(prev);
          next.delete(s.id);
          return next;
        });
      }
    },
    [testFa, testEn],
  );

  // ── تست همه رسانه‌های فعال (۳تایی هم‌زمان) ──
  const runTestAll = useCallback(async () => {
    if (!testFa.trim() && !testEn.trim()) {
      toast.error('کلمه کلیدی تست را وارد کنید');
      return;
    }
    const targets = items.filter((s) => s.enabled);
    if (targets.length === 0) return;
    setTestAll({ running: true, done: 0, total: targets.length });
    let okCount = 0;
    let idx = 0;
    const worker = async () => {
      while (idx < targets.length) {
        const current = targets[idx++];
        const outcome = await runTestFor(current);
        if (outcome && (outcome.status === 'done' || outcome.status === 'partial')) okCount++;
        setTestAll((prev) => ({ ...prev, done: prev.done + 1 }));
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, worker));
    setTestAll({ running: false, done: 0, total: 0 });
    toast.success(`تست کامل شد — ${faNum(okCount)} از ${faNum(targets.length)} رسانه خبر برگرداندند`, {
      description: 'رسانه‌های بدون نتیجه را با دکمه تست ردیف بررسی و در صورت نیاز غیرفعال کنید',
    });
  }, [items, testFa, testEn, runTestFor]);

  // فیلتر فهرست
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((s) => {
      if (langFilter !== 'all' && s.language !== langFilter) return false;
      if (!q) return true;
      return `${s.nameFa} ${s.nameEn} ${s.domain}`.toLowerCase().includes(q);
    });
  }, [items, query, langFilter]);

  const faCount = items.filter((s) => s.language === 'fa').length;
  const enCount = items.filter((s) => s.language === 'en').length;
  const nowTs = Date.now();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-1rem)] sm:max-w-3xl lg:max-w-4xl max-h-[92vh] overflow-hidden flex flex-col gap-3" dir="rtl">
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-[15px]">مدیریت رسانه‌ها</DialogTitle>
          <DialogDescription className="text-[12px]">
            رسانه‌ها را اضافه، فعال/غیرفعال یا تست کنید. هر رسانه حتی بدون RSS از سه مسیر پوشش داده می‌شود (موتور جست‌وجو + Bing News + سایت‌مپ خبر).
          </DialogDescription>
        </DialogHeader>

        {/* نوار تست پوشش با کلمات کلیدی پایش */}
        <div className="shrink-0 rounded-lg border bg-primary/5 p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <FlaskConical className="h-3.5 w-3.5 text-primary" aria-hidden />
            <span className="text-[12px] font-semibold">تست پوشش رسانه‌ها با کلمه کلیدی</span>
            <span className="text-[10px] text-muted-foreground">(پیش‌فرض: کلمات پایش فعال)</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Input dir="rtl" placeholder="کلمه فارسی — مثال: نفت" value={testFa} onChange={(e) => setTestFa(e.target.value)} className="h-8 text-[12px]" />
            <Input dir="ltr" placeholder="English keyword — oil" value={testEn} onChange={(e) => setTestEn(e.target.value)} className="h-8 text-[12px] text-left" />
            <Button onClick={runTestAll} disabled={testAll.running || (!testFa.trim() && !testEn.trim())} size="sm" className="h-8 gap-1.5 text-[12px]">
              {testAll.running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ListChecks className="h-3.5 w-3.5" />}
              تست همه رسانه‌ها
            </Button>
            <div className="flex h-8 items-center justify-center rounded-md border bg-background text-[11px] text-muted-foreground tabular-nums" aria-live="polite">
              {testAll.running ? `در حال تست: ${faNum(testAll.done)}/${faNum(testAll.total)}` : `${faNum(items.filter((s) => s.enabled).length)} رسانه فعال`}
            </div>
          </div>
        </div>

        {/* فرم افزودن — تاشو برای آزاد کردن فضا */}
        <div className="shrink-0 rounded-lg border">
          <button
            type="button"
            onClick={() => setAddFormOpen((v) => !v)}
            className="flex w-full items-center gap-1.5 bg-muted/30 px-3 py-2 text-[13px] font-semibold transition-colors hover:bg-muted/50"
            aria-expanded={addFormOpen}
          >
            <Plus className="h-3.5 w-3.5" />
            افزودن رسانه جدید
            <ChevronDown className={`mr-auto h-3.5 w-3.5 transition-transform ${addFormOpen ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          {addFormOpen && (
            <div className="space-y-2.5 p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">دامنه (الزامی)</Label>
                  <Input dir="ltr" placeholder="bbc.com" value={fDomain} onChange={(e) => setFDomain(e.target.value)} className="h-8 text-[13px]" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">نام فارسی</Label>
                  <Input dir="rtl" placeholder="بی‌بی‌سی" value={fNameFa} onChange={(e) => setFNameFa(e.target.value)} className="h-8 text-[13px]" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">نام انگلیسی</Label>
                  <Input dir="ltr" placeholder="BBC" value={fNameEn} onChange={(e) => setFNameEn(e.target.value)} className="h-8 text-[13px]" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">فید RSS (اختیاری)</Label>
                  <Input dir="ltr" placeholder="https://site/rss" value={fRss} onChange={(e) => setFRss(e.target.value)} className="h-8 text-[13px]" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">زبان</Label>
                  <Select value={fLanguage} onValueChange={setFLanguage}>
                    <SelectTrigger className="h-8 text-[13px]"><SelectValue /></SelectTrigger>
                    <SelectContent dir="rtl">
                      <SelectItem value="fa">فارسی</SelectItem>
                      <SelectItem value="en">انگلیسی</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">دسته</Label>
                  <Select value={fCategory} onValueChange={setFCategory}>
                    <SelectTrigger className="h-8 text-[13px]"><SelectValue /></SelectTrigger>
                    <SelectContent dir="rtl">
                      <SelectItem value="general">عمومی</SelectItem>
                      <SelectItem value="energy">انرژی</SelectItem>
                      <SelectItem value="economy">اقتصادی</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={addSource} disabled={adding} size="sm" className="h-8 w-full text-[13px]">
                {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                افزودن به رجیستری
              </Button>
            </div>
          )}
        </div>

        {/* جست‌وجو + فیلتر زبان + شمارش */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input dir="rtl" placeholder="جست‌وجوی رسانه…" value={query} onChange={(e) => setQuery(e.target.value)} className="h-8 pr-8 text-[12px]" aria-label="جست‌وجو در فهرست رسانه‌ها" />
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="فیلتر زبان رسانه">
            {(
              [
                { key: 'all', label: 'همه' },
                { key: 'fa', label: `فارسی (${faNum(faCount)})` },
                { key: 'en', label: `خارجی (${faNum(enCount)})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setLangFilter(opt.key)}
                aria-pressed={langFilter === opt.key}
                className={`h-8 rounded-md border px-2.5 text-[11px] font-medium transition-colors ${
                  langFilter === opt.key ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-accent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-[12px]" onClick={load} disabled={loading}>
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            بروزرسانی
          </Button>
        </div>

        {/* فهرست رسانه‌ها — شبکه دوستونه در نمایشگر بزرگ */}
        <ScrollArea className="min-h-0 flex-1 news-scroll -mx-1 px-1" style={{ maxHeight: '48vh' }}>
          <div className="grid grid-cols-1 gap-1.5 pb-2 lg:grid-cols-2">
            {filtered.map((s) => {
              const oc = outcomes[s.id];
              return (
                <div key={s.id} className={`flex items-center gap-2 rounded-lg border p-2.5 ${s.enabled === false ? 'opacity-60' : ''}`}>
                  <img src={s.logo} alt="" className="h-6 w-6 rounded-full border shrink-0" loading="lazy" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[13px] font-medium truncate max-w-[140px]" title={s.nameFa}>{s.nameFa}</span>
                      <Badge variant="outline" className="text-[9px] px-1 py-0 shrink-0">{s.language === 'fa' ? 'فارسی' : 'خارجی'}</Badge>
                      {s.custom && <Badge variant="secondary" className="text-[9px] px-1 py-0 shrink-0">سفارشی</Badge>}
                      {oc ? (
                        <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0 text-[10px] shrink-0 ${TEST_CLASS[oc.status]}`}>
                          {TEST_LABEL[oc.status]}
                          {oc.status === 'done' || oc.status === 'partial' ? ` · ${faNum(oc.accepted)} خبر` : ''}
                        </span>
                      ) : (
                        s.lastStatus && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground shrink-0">
                            <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[s.lastStatus] ?? 'bg-zinc-400'}`} />
                            {STATUS_LABEL[s.lastStatus] ?? s.lastStatus}
                            {s.lastOkAt ? <span title={new Date(s.lastOkAt).toLocaleString('fa-IR')}>({relativeFa(new Date(s.lastOkAt), new Date(nowTs))})</span> : null}
                          </span>
                        )
                      )}
                    </div>
                    <div dir="ltr" className="truncate text-left text-[10px] text-muted-foreground">
                      {s.domain}
                      {s.rssUrl ? ' · RSS' : ''}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 gap-1 px-2 text-[11px]"
                    onClick={() => runTestFor(s)}
                    disabled={testingIds.has(s.id) || testAll.running || s.enabled === false}
                    aria-label={`تست ${s.nameFa} با کلمه کلیدی پایش`}
                  >
                    {testingIds.has(s.id) ? <Loader2 className="h-3 w-3 animate-spin" /> : <FlaskConical className="h-3 w-3" />}
                    تست
                  </Button>
                  <Switch checked={s.enabled} onCheckedChange={(v) => toggleEnabled(s, v)} disabled={busyId === s.id} aria-label={`فعال/غیرفعال ${s.nameFa}`} />
                  {s.custom && (
                    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-red-500 hover:text-red-600" onClick={() => removeSource(s)} disabled={busyId === s.id} aria-label={`حذف ${s.nameFa}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
            {!loading && filtered.length === 0 && (
              <div className="col-span-full py-6 text-center text-[12px] text-muted-foreground">{items.length === 0 ? 'رسانه‌ای یافت نشد' : 'رسانه‌ای با این جست‌وجو پیدا نشد'}</div>
            )}
          </div>
        </ScrollArea>

        <div className="shrink-0 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-2.5 text-[11px] leading-5 text-amber-800 dark:text-amber-200">
          رسانه‌های پیش‌فرض حذف نمی‌شوند اما می‌توانید غیرفعالشان کنید. «تست» بررسی می‌کند همان رسانه با کلمه کلیدی انتخابی خبر معتبر برمی‌گرداند (هر سه مسیر). رسانه غیرفعال از جست‌وجو و پایش حذف می‌شود.
        </div>
      </DialogContent>
    </Dialog>
  );
}
