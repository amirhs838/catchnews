'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, RefreshCw, Satellite, Sparkles, ChevronLeft, FileText, CheckCircle2, Loader2, Rocket, Settings2, Trash2, PenLine, PlugZap, CircleCheck, CircleX, BookOpen, CloudUpload, CloudOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { faNum, jalaliDate, tehranTime, relativeFa } from '@/lib/news/format-client';
import { CATEGORY_SUGGESTIONS } from '@/lib/news/newsroom-constants';

interface NewsroomListItem {
  id: number;
  url: string;
  titleOriginal: string;
  description: string | null;
  sourceId: string;
  sourceName: string;
  sourceDomain: string;
  language: string;
  publishedAtUtc: string | null;
  keywords: string;
  headline: string | null;
  lead: string | null;
  status: string;
  qualityScore: number | null;
  hasFullText: boolean;
  textLength: number;
  publishedAt: string | null;
  publishOk: boolean | null;
  publishError: string;
  createdAt: string;
  updatedAt: string;
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  approved: { label: 'در انتظار متن کامل خبر', className: 'bg-amber-500/15 text-amber-700 border-amber-500/30' },
  text_submitted: { label: 'متن ثبت شد — آماده بازنویسی', className: 'bg-sky-500/15 text-sky-700 border-sky-500/30' },
  rewritten: { label: 'بازنویسی‌شده — آماده ایجاد پست', className: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30' },
  published: { label: 'پست ایجاد شد', className: 'bg-zinc-500/15 text-zinc-700 border-zinc-500/30' },
};

const FILTERS: { key: string; label: string }[] = [
  { key: 'all', label: 'همه' },
  { key: 'approved', label: 'در انتظار متن' },
  { key: 'text_submitted', label: 'آماده بازنویسی' },
  { key: 'rewritten', label: 'بازنویسی‌شده' },
  { key: 'published', label: 'ایجاد پست‌شده' },
];

function parseKw(json: string): string[] {
  try {
    const arr = JSON.parse(json) as string[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export default function NewsroomPage() {
  const router = useRouter();
  const [items, setItems] = useState<NewsroomListItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfgUrl, setCfgUrl] = useState('');
  const [cfgToken, setCfgToken] = useState('');
  const [cfgSaving, setCfgSaving] = useState(false);
  const [cfgTesting, setCfgTesting] = useState(false);
  const [cfgTest, setCfgTest] = useState<{ ok: boolean; httpStatus: number; ms: number; error?: string; responseBody?: string } | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  // ساخت خبر دستی
  const [manualOpen, setManualOpen] = useState(false);
  const [mTitle, setMTitle] = useState('');
  const [mUrl, setMUrl] = useState('');
  const [mCategory, setMCategory] = useState('');
  const [mText, setMText] = useState('');
  const [creating, setCreating] = useState(false);

  const loadConfig = useCallback(() => {
    fetch('/api/newsroom/publish-config', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setCfgUrl(d.url ?? '');
        setCfgToken(d.token ?? '');
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const saveConfig = useCallback(async () => {
    setCfgSaving(true);
    try {
      const res = await fetch('/api/newsroom/publish-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cfgUrl, token: cfgToken }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'ذخیره ناموفق بود');
      toast.success('تنظیمات انتشار ذخیره شد', { description: d.url ? 'دکمه ایجاد پست payload را به این endpoint ارسال می‌کند' : 'endpoint خالی است — payload فقط ذخیره می‌شود' });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCfgSaving(false);
    }
  }, [cfgUrl, cfgToken]);

  // ── تست اتصال به endpoint سایت مقصد (قبل از ایجاد پست واقعی) ──
  const testConnection = useCallback(async () => {
    setCfgTesting(true);
    setCfgTest(null);
    try {
      const res = await fetch('/api/newsroom/publish-config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cfgUrl.trim(), token: cfgToken.trim() }),
      });
      const d = await res.json();
      setCfgTest({ ok: Boolean(d.ok), httpStatus: d.httpStatus ?? 0, ms: d.ms ?? 0, error: d.error, responseBody: d.responseBody });
      if (d.ok) toast.success('اتصال به سایت موفق بود', { description: `HTTP ${d.httpStatus} — ${d.ms}ms` });
    } catch (e) {
      setCfgTest({ ok: false, httpStatus: 0, ms: 0, error: (e as Error).message });
    } finally {
      setCfgTesting(false);
    }
  }, [cfgUrl, cfgToken]);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch(`/api/newsroom?status=${filter}`, { cache: 'no-store' });
      const d = await res.json();
      if (d.items) setItems(d.items);
      if (d.counts) setCounts(d.counts);
    } catch {
      // خطای موقت — داده قبلی باقی می‌ماند
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => load(true), 30000);
    const n = setInterval(() => setNow(new Date()), 30000);
    return () => {
      clearInterval(t);
      clearInterval(n);
    };
  }, [load]);

  // ── حذف خبر بی‌استفاده از نیوزروم ──
  const removeItem = useCallback(
    async (id: number) => {
      setDeletingId(id);
      try {
        const res = await fetch(`/api/newsroom/${id}`, { method: 'DELETE' });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'حذف ناموفق بود');
        toast.success('خبر از نیوزروم حذف شد');
        setItems((prev) => prev.filter((x) => x.id !== id));
        await load(true);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setDeletingId(null);
      }
    },
    [load],
  );

  // ── ساخت خبر دستی: متن خام ادمین + تکمیل خودکار با هوش مصنوعی ──
  const createManual = useCallback(async () => {
    if (mText.trim().length < 80) {
      toast.error('متن خبر بسیار کوتاه است — حداقل ۸۰ نویسه لازم است');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/newsroom/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: mTitle, url: mUrl, rawText: mText, category: mCategory }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'ساخت خبر ناموفق بود');
      toast.success(d.rewritten ? 'خبر ساخته و با هوش مصنوعی بازنویسی شد' : d.processing ? 'خبر ثبت شد — پردازش هوش مصنوعی در پس‌زمینه اجرا می‌شود' : 'خبر ثبت شد', {
        description: d.warning
          ?? (d.rewritten
            ? 'برای بازبینی نهایی ادامه ویرایش را بزنید'
            : d.processing
              ? 'نتیجه ترجمه/بازنویسی به‌صورت خودکار در صفحه ویرایش نمایش داده می‌شود'
              : 'بازنویسی خودکار انجام نشد — از صفحه ویرایش دوباره تلاش کنید'),
      });
      setManualOpen(false);
      setMTitle('');
      setMUrl('');
      setMCategory('');
      setMText('');
      router.push(`/newsroom/${d.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCreating(false);
    }
  }, [mText, mTitle, mUrl, mCategory, router]);

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      {/* هدر پنل */}
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Sparkles className="h-5 w-5" aria-hidden />
          </span>
          <div className="leading-tight">
            <h1 className="text-[15px] font-bold tracking-tight">نیوزروم پتروتایمز</h1>
            <p className="hidden text-[11px] text-muted-foreground sm:block">اخبار تأییدشده تحریریه — از ثبت متن تا ایجاد پست</p>
          </div>
          <div className="mr-auto flex items-center gap-2">
            <Button size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => setManualOpen(true)}>
              <PenLine className="h-3.5 w-3.5" aria-hidden />
              ساخت خبر دستی
            </Button>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => setCfgOpen((v) => !v)} aria-expanded={cfgOpen}>
              <Settings2 className="h-3.5 w-3.5" />
              تنظیمات انتشار
            </Button>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-[12px]" onClick={() => load(true)} disabled={refreshing}>
              {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              به‌روزرسانی
            </Button>
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-[12px]" asChild>
              <Link href="/">
                <Satellite className="h-3.5 w-3.5" />
                سامانه رصد اخبار
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-4 px-4 py-5">
        {/* تنظیمات انتشار (endpoint سایت مقصد) */}
        {cfgOpen && (
          <Card className="border-dashed">
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Rocket className="h-4 w-4 text-primary" aria-hidden />
                <h3 className="text-[13px] font-bold">اتصال به سایت (اختیاری)</h3>
                <Link
                  href="/newsroom/integration"
                  target="_blank"
                  rel="noreferrer"
                  className="mr-auto flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <BookOpen className="h-3 w-3" aria-hidden /> راهنمای اتصال برای کارشناس سایت
                </Link>
              </div>
              <p className="text-[12px] leading-6 text-muted-foreground">
                در صورت تنظیم، دکمه «ایجاد پست» payload استاندارد را با POST به این آدرس ارسال می‌کند (هدر Authorization: Bearer). اگر خالی باشد، payload فقط ذخیره می‌شود و از مسیر
                <code dir="ltr" className="mx-1 rounded bg-muted px-1">POST /api/newsroom/[id]/publish</code>
                قابل مصرف است. کارشناس سایت باید endpoint را طبق <Link href="/newsroom/integration" target="_blank" rel="noreferrer" className="text-primary underline">راهنمای اتصال</Link> راه‌اندازی کند.
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[12px]">آدرس endpoint سایت مقصد</Label>
                  <Input value={cfgUrl} onChange={(e) => setCfgUrl(e.target.value)} placeholder="https://petrotimes.ir/api/newsroom-webhook" dir="ltr" className="text-left text-[12px]" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[12px]">توکن احراز هویت (اختیاری)</Label>
                  <Input value={cfgToken} onChange={(e) => setCfgToken(e.target.value)} placeholder="Secret token" dir="ltr" className="text-left text-[12px]" type="password" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={saveConfig} disabled={cfgSaving} className="gap-1.5">
                  {cfgSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                  ذخیره تنظیمات
                </Button>
                <Button size="sm" variant="outline" onClick={testConnection} disabled={cfgTesting || !cfgUrl.trim()} className="gap-1.5">
                  {cfgTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
                  {cfgTesting ? 'در حال تست…' : 'تست اتصال'}
                </Button>
                {!cfgUrl.trim() && <span className="text-[11px] text-muted-foreground">برای تست اتصال ابتدا آدرس endpoint را وارد کنید</span>}
              </div>

              {cfgTest && (
                <div
                  role="status"
                  className={`rounded-lg border p-3 text-[12px] leading-6 ${
                    cfgTest.ok ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800' : 'border-destructive/40 bg-destructive/10 text-destructive'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {cfgTest.ok ? <CircleCheck className="h-4 w-4" aria-hidden /> : <CircleX className="h-4 w-4" aria-hidden />}
                    {cfgTest.ok
                      ? `اتصال موفق — سایت مقصد پاسخ داد (HTTP ${faNum(cfgTest.httpStatus)} — ${faNum(cfgTest.ms)} میلی‌ثانیه)`
                      : `اتصال ناموفق${cfgTest.httpStatus ? ` (HTTP ${faNum(cfgTest.httpStatus)})` : ''}`}
                  </div>
                  {!cfgTest.ok && cfgTest.error && <p className="mt-1 whitespace-pre-wrap break-all" dir="auto">{cfgTest.error}</p>}
                  {!cfgTest.ok && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      کارشناس سایت باید endpoint مطابق <Link href="/newsroom/integration" target="_blank" rel="noreferrer" className="text-primary underline">راهنمای اتصال</Link> راه‌اندازی کند و برای هر POST حتی ping پاسخ 2xx با <code dir="ltr">{"{"}"ok":true{"}"}</code> بدهد.
                    </p>
                  )}
                  {cfgTest.ok && cfgTest.responseBody && <p className="mt-1 truncate text-[11px] opacity-70" dir="ltr">{cfgTest.responseBody}</p>}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* فیلتر وضعیت */}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="فیلتر وضعیت اخبار">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            const count = counts[f.key] ?? 0;
            return (
              <button
                key={f.key}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={`flex h-9 items-center gap-2 rounded-full border px-4 text-[13px] font-medium transition-colors ${
                  active ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                {f.label}
                <span className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${active ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                  {faNum(count)}
                </span>
              </button>
            );
          })}
        </div>

        {/* فهرست اخبار */}
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-xl border bg-card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card py-16 text-center">
            <CheckCircle2 className="h-10 w-10 text-muted-foreground/40" aria-hidden />
            <p className="text-[14px] font-medium text-muted-foreground">خبری با این وضعیت در نیوزروم نیست</p>
            <p className="max-w-md text-[12px] leading-6 text-muted-foreground/80">
              اخبار پس از زدن دکمه «قبول» در تلگرام به‌صورت خودکار وارد این پنل می‌شوند.
            </p>
          </div>
        ) : (
          <ul className="space-y-3" aria-label="فهرست اخبار تأییدشده">
            {items.map((it) => {
              const meta = STATUS_META[it.status] ?? STATUS_META.approved;
              const pub = it.publishedAtUtc ? new Date(it.publishedAtUtc) : null;
              return (
                <li key={it.id}>
                  <div className="group rounded-xl border bg-card p-4 shadow-sm transition-all hover:border-primary/40 hover:shadow-md">
                    <Link href={`/newsroom/${it.id}`} className="block" aria-label={`ویرایش خبر: ${it.titleOriginal}`}>
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={`h-6 border text-[11px] ${meta.className}`}>
                          {meta.label}
                        </Badge>
                        <span className="text-[12px] font-semibold text-foreground/80">{it.sourceName}</span>
                        <span className="text-[11px] text-muted-foreground" dir="ltr">
                          {it.sourceDomain}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {pub ? `${jalaliDate(pub)} | ساعت ${tehranTime(pub)}` : 'تاریخ نامشخص'}
                        </span>
                        <span className="text-[11px] text-muted-foreground/80">({relativeFa(pub ?? new Date(it.createdAt), now)})</span>
                        {it.language === 'en' && (
                          <Badge variant="outline" className="h-5 border px-1.5 text-[10px] text-muted-foreground">
                            EN
                          </Badge>
                        )}
                      </div>
                      <h2 className="mb-1.5 text-[15px] font-bold leading-7 group-hover:text-primary">{it.titleOriginal}</h2>
                      {(it.lead || it.description) && (
                        <p className="line-clamp-2 text-[13px] leading-6 text-muted-foreground">{it.lead || it.description}</p>
                      )}
                    </Link>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {parseKw(it.keywords).slice(0, 4).map((k) => (
                        <span key={k} className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                          {k}
                        </span>
                      ))}
                      {it.hasFullText && (
                        <span className="flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-700">
                          <FileText className="h-3 w-3" aria-hidden /> متن کامل ثبت شده{it.textLength > 0 ? ` (${faNum(it.textLength)} نویسه)` : ''}
                        </span>
                      )}
                      {it.headline && (
                        <span className="flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] text-primary">
                          <Sparkles className="h-3 w-3" aria-hidden /> بازنویسی‌شده
                        </span>
                      )}
                      {it.status === 'published' &&
                        (it.publishOk === true ? (
                          <span className="flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-700" title="payload با موفقیت به endpoint سایت ارسال شد">
                            <CloudUpload className="h-3 w-3" aria-hidden /> ارسال‌شده به سایت
                          </span>
                        ) : it.publishOk === false ? (
                          <span
                            className="flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-[11px] text-destructive"
                            title={it.publishError || 'ارسال به endpoint سایت ناموفق بود — از صفحه ویرایش دوباره تلاش کنید'}
                          >
                            <CloudOff className="h-3 w-3" aria-hidden /> خطای ارسال به سایت
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 rounded-md bg-zinc-500/10 px-2 py-0.5 text-[11px] text-zinc-600" title="payload ذخیره شد — endpoint سایت تنظیم نشده یا نتیجه ارسال ثبت نشده">
                            <FileText className="h-3 w-3" aria-hidden /> payload ذخیره شد
                          </span>
                        ))}
                      <Link
                        href={`/newsroom/${it.id}`}
                        className="mr-auto flex items-center gap-1 text-[11px] text-muted-foreground transition-colors group-hover:text-primary"
                      >
                        ادامه ویرایش <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                      {it.url.startsWith('http') && (
                        <a
                          href={it.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                          aria-label="باز کردن خبر اصلی در تب جدید"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden /> خبر اصلی
                        </a>
                      )}
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button
                            type="button"
                            className="flex items-center gap-1 rounded-md border border-destructive/30 px-2 py-1 text-[11px] text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                            disabled={deletingId === it.id}
                            aria-label={`حذف خبر: ${it.titleOriginal}`}
                          >
                            {deletingId === it.id ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <Trash2 className="h-3 w-3" aria-hidden />} حذف
                          </button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>این خبر حذف شود؟</AlertDialogTitle>
                            <AlertDialogDescription asChild>
                              <div className="space-y-1.5 text-[13px] leading-6">
                                <p>خبر بی‌استفاده از پنل تحریریه حذف می‌شود و قابل بازگشت نیست.</p>
                                <p className="line-clamp-2 text-[12px] text-muted-foreground">{it.titleOriginal}</p>
                              </div>
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>انصراف</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => removeItem(it.id)}
                              disabled={deletingId === it.id}
                              className="bg-destructive text-white hover:bg-destructive/90"
                            >
                              {deletingId === it.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                              حذف کن
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      {/* دیالوگ ساخت خبر دستی */}
      <Dialog open={manualOpen} onOpenChange={(v) => !creating && setManualOpen(v)}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-hidden flex flex-col gap-3" dir="rtl">
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2 text-[15px]">
              <PenLine className="h-4 w-4 text-primary" aria-hidden />
              ساخت خبر دستی
            </DialogTitle>
            <DialogDescription className="text-[12px] leading-6">
              متن خام خبر را بنویسید یا بچسبانید — هوش مصنوعی طبق مسترپرامپت تحریریه، تیتر، لید، بدنه، دسته‌بندی، برچسب‌ها و سئو را کامل می‌کند. خبر پس از ساخت به فهرست نیوزروم اضافه و صفحه ویرایش باز می‌شود.
            </DialogDescription>
          </DialogHeader>

          <div className="grid shrink-0 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-[12px]">عنوان خبر (اختیاری)</Label>
              <Input value={mTitle} onChange={(e) => setMTitle(e.target.value)} placeholder="تیتر پیشنهادی — اگر خالی باشد از متن برداشته می‌شود" className="text-[13px]" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-[12px]">لینک منبع (اختیاری)</Label>
              <Input dir="ltr" value={mUrl} onChange={(e) => setMUrl(e.target.value)} placeholder="اختیاری — اگر خالی باشد لینک اصلی خودکار از وب یافت می‌شود" className="text-left text-[13px]" />
            </div>
          </div>

          <div className="shrink-0 space-y-1.5">
            <Label className="text-[12px]">دسته‌بندی (اختیاری)</Label>
            <Input value={mCategory} onChange={(e) => setMCategory(e.target.value)} placeholder="دسته‌بندی خبر — آزاد بنویسید یا از پیشنهادها انتخاب کنید؛ اگر خالی باشد هوش مصنوعی انتخاب می‌کند" className="text-[13px]" />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="دسته‌بندی‌های پیشنهادی">
              {CATEGORY_SUGGESTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setMCategory(c)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                    mCategory === c ? 'border-primary/40 bg-primary/10 font-medium text-primary' : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">دسته‌بندی انتخابی شما در بازنویسی‌های بعدی حفظ می‌شود.</p>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-[12px]">متن خام خبر *</Label>
              <span className={`text-[11px] tabular-nums ${mText.trim().length < 80 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {faNum(mText.length)} نویسه — حداقل {faNum(80)}
              </span>
            </div>
            <Textarea
              value={mText}
              onChange={(e) => setMText(e.target.value)}
              placeholder={'متن کامل خبر را اینجا بنویسید یا بچسبانید…\n\nمیان‌تیترها را با ## در ابتدای خط جدا کنید (اختیاری — هوش مصنوعی خودش بدنه را ساختار می‌دهد).'}
              className="min-h-[220px] flex-1 resize-none text-[13px] leading-7 news-scroll"
              aria-label="متن خام خبر"
            />
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2">
            <p className="text-[11px] leading-5 text-muted-foreground">
              پس از ساخت، همه فیلدها در صفحه ویرایش قابل اصلاح هستند؛ قبل از «ایجاد پست» بازبینی کنید.
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-9" onClick={() => setManualOpen(false)} disabled={creating}>
                انصراف
              </Button>
              <Button size="sm" className="h-9 gap-1.5" onClick={createManual} disabled={creating || mText.trim().length < 80}>
                {creating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
                {creating ? 'در حال ساخت…' : 'ساخت خبر با هوش مصنوعی'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <footer className="mt-auto border-t bg-muted/40 py-4">
        <div className="mx-auto max-w-6xl px-4 text-center text-[11px] leading-5 text-muted-foreground">
          <p>
            نیوزروم پتروتایمز — جریان تحریریه: تأیید در تلگرام ← ثبت متن کامل خبر ← بازنویسی با هوش مصنوعی طبق مسترپرامپت ← ویرایش و ایجاد پست
          </p>
          <p>همه زمان‌ها به وقت تهران و تقویم شمسی است.</p>
        </div>
      </footer>
    </div>
  );
}
