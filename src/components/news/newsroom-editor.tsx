'use client';

// ─────────────────────────────────────────────────────────────
// NewsroomEditor — ویرایشگر تحریریه پتروتایمز
// سه بخش: محتوا (AI) / سئو (AI) / نمایش در سایت (ادمین)
// + ثبت متن کامل خبر + بازنویسی قدم‌به‌قدم با هوش مصنوعی + ایجاد پست
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Loader2,
  Save,
  Rocket,
  ImagePlus,
  Trash2,
  ExternalLink,
  ArrowRight,
  FileText,
  ShieldCheck,
  RefreshCw,
  Copy,
  Video,
  Info,
  PenLine,
  Braces,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { faNum, jalaliDate, tehranTime } from '@/lib/news/format-client';
import { CATEGORY_SUGGESTIONS } from '@/lib/news/newsroom-constants';
import { isPureEnglishSource } from '@/lib/news/translation';

interface NewsroomItem {
  id: number;
  articleId: number | null;
  url: string;
  titleOriginal: string;
  description: string | null;
  sourceId: string;
  sourceName: string;
  sourceDomain: string;
  language: string;
  publishedAtUtc: string | null;
  keywords: string;
  fullText: string | null;
  rotitle: string | null;
  headline: string | null;
  lead: string | null;
  body: string | null;
  category: string | null;
  tags: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  metaKeywords: string | null;
  slug: string | null;
  focusKeyword: string | null;
  qualityScore: number | null;
  aiNotes: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  videoUrl: string | null;
  status: string;
  publishedPayload: string | null;
  publishedAt: string | null;
  publishResult: string | null;
}

interface PublishPayload {
  post: Record<string, unknown> & { seo: Record<string, unknown>; media: Record<string, unknown>; source: Record<string, unknown> };
  meta: Record<string, unknown>;
}

type FillState = 'idle' | 'filling' | 'filled';

const FILL_ORDER: { key: keyof Fields; label: string }[] = [
  { key: 'rotitle', label: 'روتیتر' },
  { key: 'headline', label: 'تیتر' },
  { key: 'lead', label: 'لید' },
  { key: 'body', label: 'بدنه خبر' },
  { key: 'category', label: 'دسته‌بندی' },
  { key: 'tags', label: 'برچسب‌ها' },
  { key: 'metaTitle', label: 'عنوان متا' },
  { key: 'metaDescription', label: 'توضیحات متا' },
  { key: 'metaKeywords', label: 'کلمات کلیدی' },
];

interface Fields {
  rotitle: string;
  headline: string;
  lead: string;
  body: string;
  category: string;
  tags: string;
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string;
  slug: string;
  focusKeyword: string;
  imageUrl: string;
  imageAlt: string;
  videoUrl: string;
}

const EMPTY_FIELDS: Fields = {
  rotitle: '',
  headline: '',
  lead: '',
  body: '',
  category: '',
  tags: '',
  metaTitle: '',
  metaDescription: '',
  metaKeywords: '',
  slug: '',
  focusKeyword: '',
  imageUrl: '',
  imageAlt: '',
  videoUrl: '',
};

const STATUS_LABEL: Record<string, string> = {
  approved: 'در انتظار متن کامل خبر',
  text_submitted: 'متن ثبت شد — آماده بازنویسی',
  rewritten: 'بازنویسی‌شده — آماده ایجاد پست',
  published: 'پست ایجاد شد',
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function NewsroomEditor({ id }: { id: number }) {
  const [item, setItem] = useState<NewsroomItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [textDraft, setTextDraft] = useState('');
  const [savingText, setSavingText] = useState(false);
  const [rewriting, setRewriting] = useState(false);
  const [fillState, setFillState] = useState<Record<string, FillState>>({});
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [payloadOpen, setPayloadOpen] = useState(false);
  const [lastPayload, setLastPayload] = useState<PublishPayload | null>(null);
  const [forwardInfo, setForwardInfo] = useState<{ forwarded: boolean; forwardError: string } | null>(null);
  const [uploading, setUploading] = useState<'image' | 'video' | null>(null);
  const [showFullText, setShowFullText] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [savingUrl, setSavingUrl] = useState(false);
  const [urlSearching, setUrlSearching] = useState(false);
  const [urlSearchHint, setUrlSearchHint] = useState('');
  const urlSearchRanRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // سیاست تحریریه: متن کاملاً انگلیسی (بدون حرف فارسی) → حالت ترجمه دقیق، نه بازنویسی
  const englishMode = isPureEnglishSource(textDraft);

  const setField = useCallback((key: keyof Fields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  }, []);

  // ── بارگذاری ──
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setForwardInfo(null);
    try {
      const res = await fetch(`/api/newsroom/${id}`, { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok || !d.item) throw new Error(d.error || 'خطا در دریافت خبر');
      const it = d.item as NewsroomItem;
      setItem(it);
      setTextDraft(it.fullText ?? '');
      setFields({
        rotitle: it.rotitle ?? '',
        headline: it.headline ?? '',
        lead: it.lead ?? '',
        body: it.body ?? '',
        category: it.category ?? '',
        tags: it.tags ?? '',
        metaTitle: it.metaTitle ?? '',
        metaDescription: it.metaDescription ?? '',
        metaKeywords: it.metaKeywords ?? '',
        slug: it.slug ?? '',
        focusKeyword: it.focusKeyword ?? '',
        imageUrl: it.imageUrl ?? '',
        imageAlt: it.imageAlt ?? '',
        videoUrl: it.videoUrl ?? '',
      });
      setDirty(false);
      // وضعیت ارسال به سایت از رکورد قبلی «ایجاد پست»
      if (it.publishResult) {
        try {
          const r = JSON.parse(it.publishResult) as { forwarded?: boolean; forwardError?: string };
          if (typeof r.forwarded === 'boolean') setForwardInfo({ forwarded: r.forwarded, forwardError: r.forwardError ?? '' });
        } catch {
          // رکورد ناقص — بی‌اهمیت
        }
      }
      if (it.publishedPayload) {
        try {
          setLastPayload(JSON.parse(it.publishedPayload) as PublishPayload);
        } catch {}
      }
    } catch (e) {
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // ── پر کردن قدم‌به‌قدم فیلدها از خروجی AI — مشترک بین «ثبت متن» و «بازنویسی مجدد» ──
  const fillFromItem = useCallback(async (it: NewsroomItem, result?: { qualityScore?: number; notes?: string; mode?: string }) => {
    const values: Record<string, string> = {
      rotitle: it.rotitle ?? '',
      headline: it.headline ?? '',
      lead: it.lead ?? '',
      body: it.body ?? '',
      category: it.category ?? '',
      tags: it.tags ?? '',
      metaTitle: it.metaTitle ?? '',
      metaDescription: it.metaDescription ?? '',
      metaKeywords: it.metaKeywords ?? '',
      slug: it.slug ?? '',
      focusKeyword: it.focusKeyword ?? '',
    };
    // فیلدها دونه‌دونه پر می‌شوند (ترتیب: محتوا سپس سئو)
    for (const f of FILL_ORDER) {
      setFillState((s) => ({ ...s, [f.key]: 'filling' }));
      await sleep(300);
      setFields((prev) => ({ ...prev, [f.key]: values[f.key] ?? '' }));
      setFillState((s) => ({ ...s, [f.key]: 'filled' }));
    }
    await sleep(600);
    setFillState({});
    setItem(it);
    setTextDraft(it.fullText ?? '');
    setDirty(false);
    const score = result?.qualityScore;
    const notes = result?.notes ?? '';
    const mode = result?.mode ?? 'rewrite';
    toast.success(mode === 'translate' ? 'ترجمه دقیق خبر انگلیسی کامل شد' : 'بازنویسی با هوش مصنوعی کامل شد', {
      description:
        mode === 'translate'
          ? `ترجمه بدون بازنویسی و بدون کم یا زیاد کردن انجام شد${score !== undefined ? ` — امتیاز: ${faNum(score)}/۱۰۰` : ''}`
          : score !== undefined
            ? `امتیاز کنترل کیفیت: ${faNum(score)}/۱۰۰${notes ? ` — ${notes.slice(0, 90)}` : ''}`
            : undefined,
      duration: 6000,
    });
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400);
  }, []);

  // ── Polling پس‌زمینه — پس از ذخیرهٔ فوری متن، نتیجه ترجمه/بازنویسی خودکار دریافت می‌شود ──
  // ذخیره متن همیشه فوری موفق است؛ پردازش AI سرورِ پس‌زمینه است. هر ۵ ثانیه وضعیت خبر
  // خوانده می‌شود: status=rewritten → فیلدها قدم‌به‌قدم پر می‌شوند؛ خطای پس‌زمینه در
  // aiNotes → پیام خطا؛ سقف ۸ دقیقه → توقف polling با پیام راهنما.
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopBackgroundPoll = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);
  useEffect(() => () => stopBackgroundPoll(), [stopBackgroundPoll]);

  const startBackgroundPoll = useCallback(() => {
    stopBackgroundPoll();
    const startedAt = Date.now();
    let lastNotes = '';
    pollTimerRef.current = setInterval(async () => {
      if (Date.now() - startedAt > 8 * 60 * 1000) {
        stopBackgroundPoll();
        setRewriting(false);
        toast.warning('پردازش پس‌زمینه طولانی شده است', {
          description: 'متن ذخیره شده است؛ اگر پردازش کامل نشده بود، با بازخوانی صفحه یا دکمه «شروع بازنویسی» نتیجه را بررسی کنید.',
          duration: 8000,
        });
        return;
      }
      try {
        const res = await fetch(`/api/newsroom/${id}`, { cache: 'no-store' });
        const d = await res.json();
        if (!res.ok || !d.item) return;
        const it = d.item as NewsroomItem;
        const notes = it.aiNotes ?? '';
        if (it.status === 'rewritten') {
          stopBackgroundPoll();
          setRewriting(false);
          await fillFromItem(it, {
            qualityScore: it.qualityScore ?? undefined,
            notes,
            mode: isPureEnglishSource(it.fullText ?? '') ? 'translate' : 'rewrite',
          });
          return;
        }
        if (notes !== lastNotes && notes.includes('پردازش پس‌زمینه ناموفق بود')) {
          stopBackgroundPoll();
          setRewriting(false);
          setItem(it);
          const errPart = notes.split('پردازش پس‌زمینه ناموفق بود:')[1]?.split('|')[0]?.trim();
          toast.error('پردازش پس‌زمینه ناموفق بود — متن ذخیره شده است', {
            description: errPart?.slice(0, 180) || 'از دکمه «شروع بازنویسی» دوباره تلاش کنید.',
            duration: 10000,
          });
          return;
        }
        lastNotes = notes;
      } catch {
        // خطای شبکه موقت — تیک بعدی دوباره تلاش می‌کند
      }
    }, 5000);
  }, [id, fillFromItem, stopBackgroundPoll]);

  // اگر خبر در وضعیت «پردازش پس‌زمینه» است (ساخت دستی یا بازخوانی صفحه در میانه پردازش)،
  // polling از همان لحظه ورود ادامه پیدا می‌کند تا نتیجه خودکار نمایش داده شود —
  // اجرای ناموفق قبلی (نشانه + خطا) دوباره polling/toast نمی‌شود
  useEffect(() => {
    if (loading) return;
    const notes = item?.aiNotes ?? '';
    const inProgress =
      item?.status === 'text_submitted' &&
      notes.includes('در حال پردازش پس‌زمینه') &&
      !notes.includes('پردازش پس‌زمینه ناموفق بود');
    if (inProgress) {
      setRewriting(true);
      startBackgroundPoll();
    }
  }, [loading, item?.id, item?.status, item?.aiNotes, startBackgroundPoll]);

  // ── ثبت متن کامل (+ پردازش خودکار AI در پس‌زمینه — الزام ادمین: ذخیره باید همیشه و سریع موفق شود) ──
  // با withTranslate=true سرور بعد از ذخیرهٔ فوری، ترجمه/بازنویسی را در پس‌زمینه اجرا می‌کند؛
  // نتیجه با polling خودکار همین‌جا نمایش داده می‌شود. با withTranslate=false فقط ذخیره می‌شود.
  const submitText = useCallback(
    async (withTranslate: boolean): Promise<boolean> => {
      const text = textDraft.trim();
      if (text.length < 80) {
        toast.error('متن کامل خبر بسیار کوتاه است', { description: 'لینک خبر را باز کنید، کل متن را کپی و کامل اینجا بچسبانید.' });
        return false;
      }
      setSavingText(true);
      if (withTranslate) {
        setFillState({});
        setShowFullText(false);
        setRewriting(true); // نوار وضعیت «در حال ترجمه/بازنویسی» حین پردازش پس‌زمینه
      }
      try {
        const res = await fetch(`/api/newsroom/${id}/text`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fullText: text, autoTranslate: withTranslate }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'ثبت متن ناموفق بود');
        // ذخیرهٔ فوری متن همیشه انجام شده است — حالت‌های ممکن: تمام‌شده (rewritten) یا پس‌زمینه (processing)
        setItem((prev) => (prev ? { ...prev, fullText: text, status: d.item?.status ?? (withTranslate ? 'text_submitted' : prev.status) } : prev));
        if (withTranslate && d.rewritten && d.item) {
          setRewriting(false);
          await fillFromItem(d.item as NewsroomItem, d.result);
        } else if (withTranslate && d.processing) {
          toast.success('متن کامل خبر ذخیره شد', {
            description: 'ترجمه/بازنویسی در پس‌زمینه اجرا می‌شود و نتیجه به‌صورت خودکار همین‌جا نمایش داده می‌شود — می‌توانید این صفحه را باز نگه دارید.',
            duration: 6000,
          });
          startBackgroundPoll();
        } else {
          if (withTranslate) setRewriting(false);
          toast.success('متن کامل خبر ثبت شد');
          if (withTranslate && d.warning) {
            toast.warning('پردازش خودکار انجام نشد', { description: d.warning, duration: 8000 });
          }
        }
        return true;
      } catch (e) {
        setRewriting(false);
        toast.error((e as Error).message);
        return false;
      } finally {
        setSavingText(false);
      }
    },
    [id, textDraft, fillFromItem, startBackgroundPoll],
  );

  // ── بازنویسی AI — پر شدن قدم‌به‌قدم فیلدها ──
  const runRewrite = useCallback(async () => {
    if (rewriting) return;
    setRewriting(true);
    setFillState({});
    setShowFullText(false);
    try {
      const res = await fetch(`/api/newsroom/${id}/rewrite`, { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'بازنویسی ناموفق بود');
      await fillFromItem(d.item as NewsroomItem, d.result);
    } catch (e) {
      toast.error((e as Error).message, { duration: 7000 });
    } finally {
      setRewriting(false);
    }
  }, [id, rewriting, fillFromItem]);

  // ── ذخیره تغییرات ──
  const save = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    try {
      const res = await fetch(`/api/newsroom/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'ذخیره ناموفق بود');
      setItem((prev) => (prev ? { ...prev, ...fields } : prev));
      setDirty(false);
      toast.success('تغییرات ذخیره شد');
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  }, [id, fields]);

  // ── آپلود رسانه ──
  const upload = useCallback(
    async (kind: 'image' | 'video', file: File) => {
      setUploading(kind);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('kind', kind);
        const res = await fetch(`/api/newsroom/${id}/upload`, { method: 'POST', body: fd });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'آپلود ناموفق بود');
        setField(kind === 'image' ? 'imageUrl' : 'videoUrl', d.url);
        await save();
        toast.success(kind === 'image' ? 'تصویر شاخص بارگذاری شد' : 'ویدیو بارگذاری شد');
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setUploading(null);
      }
    },
    [id, setField],
  );

  // ── ایجاد پست ──
  const publish = useCallback(async () => {
    setPublishing(true);
    try {
      // همیشه آخرین تغییرات را ذخیره کن
      const saved = await save();
      if (!saved) throw new Error('ابتدا تغییرات را ذخیره کنید');
      const res = await fetch(`/api/newsroom/${id}/publish`, { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'ایجاد پست ناموفق بود');
      setItem((prev) => (prev ? { ...prev, status: 'published', publishedAt: d.item?.publishedAt ?? new Date().toISOString() } : prev));
      setLastPayload(d.payload as PublishPayload);
      setForwardInfo({ forwarded: Boolean(d.forwarded), forwardError: d.forwardError ?? '' });
      setPublishOpen(false);
      setPayloadOpen(true);
      toast.success(d.destination?.status === 'DRAFT' ? 'پیش‌نویس در بیمه‌نیوز ثبت شد' : 'خبر قبلاً در بیمه‌نیوز ثبت شده است', {
        description: d.destination?.status === 'DRAFT' ? 'برای بررسی و انتشار، بخش پست‌ها در پنل بیمه‌نیوز را باز کنید' : 'ارسال مجدد، محتوای نسخهٔ موجود در سایت را تغییر نمی‌دهد',
      });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }, [id, save]);

  // ── ذخیره لینک خبر اصلی — برای خبر دستی (manual://draft) که لینک خارجی ندارد؛
  // بعد از ذخیره، دکمه «باز کردن خبر اصلی» با همان لینک واقعی فعال می‌شود ──
  const applySourceUrl = useCallback(async (raw: string): Promise<void> => {
    setSavingUrl(true);
    try {
      const res = await fetch(`/api/newsroom/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'ذخیره لینک ناموفق بود');
      setItem((prev) => (prev ? { ...prev, url: raw } : prev));
      setUrlDraft('');
    } finally {
      setSavingUrl(false);
    }
  }, [id]);

  const saveSourceUrl = useCallback(async (): Promise<void> => {
    const raw = urlDraft.trim();
    if (!/^https?:\/\/\S+$/i.test(raw)) {
      toast.error('لینک نامعتبر است — آدرس کامل با http:// یا https:// وارد کنید');
      return;
    }
    try {
      await applySourceUrl(raw);
      toast.success('لینک خبر اصلی ذخیره شد');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [urlDraft, applySourceUrl]);

  // ── یافتن خودکار لینک اصلی خبر دستی — ادمین لینک را ندارد؛ تیتر خبر در وب
  // جست‌وجو می‌شود (SearXNG) و لینک واقعی سایت منبع در همین بخش قرار می‌گیرد.
  // اگر شباهت تیتر نتیجه بالا باشد، ذخیره هم خودکار انجام می‌شود ──
  const findSource = useCallback(async (): Promise<void> => {
    if (!item || item.url.startsWith('http')) return;
    if (item.titleOriginal.trim().length < 12) {
      setUrlSearchHint('تیتر خبر برای جست‌وجوی خودکار لینک کوتاه است — لینک را دستی وارد کنید');
      return;
    }
    setUrlSearching(true);
    setUrlSearchHint('');
    try {
      const res = await fetch(`/api/newsroom/${id}/find-source`, { cache: 'no-store' });
      const d = (await res.json()) as {
        ok?: boolean;
        confident?: boolean;
        best?: { url: string; title: string; domain: string; similarity: number };
        error?: string;
      };
      if (!res.ok || d.error) throw new Error(d.error || 'جست‌وجوی لینک اصلی ناموفق بود');
      if (d.confident && d.best) {
        await applySourceUrl(d.best.url);
        toast.success('لینک اصلی خبر خودکار یافت و ذخیره شد', { description: d.best.domain || d.best.url });
      } else if (d.best) {
        setUrlDraft(d.best.url);
        setUrlSearchHint(`نزدیک‌ترین نتیجهٔ جست‌وجو (${d.best.domain}) پیشنهاد شد — بررسی کنید و «ذخیره لینک» را بزنید`);
      } else {
        setUrlSearchHint('لینکی در جست‌وجوی وب پیدا نشد — لینک را دستی وارد کنید یا «جست‌وجوی مجدد» را بزنید');
      }
    } catch (e) {
      setUrlSearchHint(`یافتن خودکار لینک ناموفق بود — ${(e as Error).message}`);
    } finally {
      setUrlSearching(false);
    }
  }, [item, id, applySourceUrl]);

  // اجرای خودکار یک‌بار، پس از باز شدن خبر دستی بدون لینک
  useEffect(() => {
    if (loading || !item || item.url.startsWith('http')) return;
    if (urlSearchRanRef.current) return;
    urlSearchRanRef.current = true;
    void findSource();
  }, [loading, item, findSource]);

  if (loading) {
    return (
      <div className="space-y-4 py-8" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-40 animate-pulse rounded-xl border bg-card" />
        ))}
      </div>
    );
  }

  if (loadError || !item) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-center">
        <p className="mb-3 text-[14px] font-medium text-destructive">{loadError || 'خبر یافت نشد'}</p>
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="h-4 w-4" /> تلاش مجدد
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/newsroom">
              <ArrowRight className="h-4 w-4" /> بازگشت به نیوزروم
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const savedText = Boolean(item.fullText?.trim());
  const isRewritten = Boolean(item.headline || fields.headline);
  const canPublish = fields.headline.trim() && fields.body.trim();
  const statusLabel = STATUS_LABEL[item.status] ?? item.status;
  // خبر دستی (manual://draft) لینک خارجی ندارد — «خبر اصلی» همان متن کامل ثبت‌شده در همین صفحه است
  const isExternalSource = item.url.startsWith('http');
  const openOriginalDraft = (): void => {
    if (!isExternalSource && savedText) setShowFullText(true);
    requestAnimationFrame(() => {
      document.getElementById('original-fulltext')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="space-y-4 pb-28">
      {/* ── کارت خبر اصلی ── */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-primary/30 bg-primary/10 text-[11px] text-primary">
              {statusLabel}
            </Badge>
            <span className="text-[13px] font-semibold">{item.sourceName}</span>
            <span className="text-[11px] text-muted-foreground" dir="ltr">
              {item.sourceDomain}
            </span>
            {item.publishedAtUtc && (
              <span className="text-[11px] text-muted-foreground">
                {jalaliDate(new Date(item.publishedAtUtc))} | ساعت {tehranTime(new Date(item.publishedAtUtc))}
              </span>
            )}
            {isExternalSource ? (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mr-auto flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden /> باز کردن خبر اصلی
              </a>
            ) : (
              <button
                type="button"
                onClick={openOriginalDraft}
                className="mr-auto flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                aria-label="نمایش متن اصلی خبر در همین صفحه"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden /> نمایش متن اصلی خبر
              </button>
            )}
          </div>
          <h2 className="text-[16px] font-bold leading-8">{item.titleOriginal}</h2>
          {item.description && <p className="text-[13px] leading-6 text-muted-foreground">{item.description}</p>}
          {!isExternalSource && (
            <div className="space-y-1.5 rounded-lg border border-dashed bg-muted/30 p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-medium text-muted-foreground">لینک خبر اصلی:</span>
                {urlSearching ? (
                  <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground" role="status">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                    در حال یافتن لینک اصلی خبر از وب…
                  </span>
                ) : (
                  <>
                    <Input
                      dir="ltr"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      placeholder="لینک اصلی خودکار از وب یافت می‌شود — یا دستی وارد کنید"
                      className="h-8 min-w-[220px] flex-1 text-[12px]"
                      aria-label="لینک اصلی خبر"
                    />
                    <Button variant="outline" size="sm" onClick={() => void saveSourceUrl()} disabled={savingUrl || !urlDraft.trim()} className="h-8 gap-1.5">
                      {savingUrl ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Save className="h-3.5 w-3.5" aria-hidden />} ذخیره لینک
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void findSource()} disabled={urlSearching} className="h-8 gap-1.5" title="جست‌وجوی دوبارهٔ لینک اصلی در وب">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden /> جست‌وجوی مجدد
                    </Button>
                  </>
                )}
              </div>
              {urlSearchHint && <p className="text-[11px] leading-5 text-muted-foreground">{urlSearchHint}</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">کلمات پایش:</span>
            {((): string[] => {
              try {
                return JSON.parse(item.keywords) as string[];
              } catch {
                return [];
              }
            })().map((k) => (
              <span key={k} className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                {k}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── مرحله ۱: ثبت متن کامل خبر ── */}
      {item.status === 'approved' && !savedText && (
        <Card id="original-fulltext" className="border-primary/40">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" aria-hidden />
              <h3 className="text-[15px] font-bold">متن کامل خبر را ثبت کنید</h3>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-dashed bg-muted/40 p-3 text-[12px] leading-6 text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                روی «باز کردن خبر اصلی» بزنید، <b className="text-foreground">کل متن خبر را کپی کنید</b> و در فیلد زیر بچسبانید؛ بعد از ذخیره، پردازش هوش مصنوعی به‌صورت خودکار اجرا می‌شود.
                <b className="text-foreground"> اگر متن کاملاً انگلیسی باشد (بدون هیچ حرف فارسی)، بازنویسی انجام نمی‌شود و فقط ترجمه دقیق — بدون کم یا زیاد کردن — جایگزین می‌شود؛ تیتر و لید و بدنه همه ترجمه و سر جای خودشان قرار می‌گیرند.</b>
              </span>
            </div>
            <Textarea
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="متن کامل خبر را اینجا بچسبانید…"
              className="min-h-[280px] text-[14px] leading-7"
              aria-label="متن کامل خبر"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-muted-foreground">{faNum(textDraft.trim().length)} نویسه ثبت شده</span>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => submitText(false)} disabled={savingText || !textDraft.trim()}>
                  {savingText ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  فقط ذخیره متن
                </Button>
                <Button size="sm" onClick={() => submitText(true)} disabled={savingText || !textDraft.trim()} className="gap-1.5">
                  {savingText ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {englishMode ? 'ذخیره متن و ترجمه دقیق با هوش مصنوعی' : 'ذخیره متن و بازنویسی با هوش مصنوعی'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* متن ثبت‌شده (قابل مشاهده) */}
      {savedText && (
        <Card id="original-fulltext">
          <CardContent className="p-4">
            <button
              className="flex w-full items-center justify-between text-[13px] font-semibold"
              onClick={() => setShowFullText((v) => !v)}
              aria-expanded={showFullText}
            >
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" aria-hidden />
                متن کامل ثبت‌شده خبر ({faNum(textDraft.trim().length)} نویسه)
              </span>
              <span className="text-[11px] text-muted-foreground">{showFullText ? 'بستن' : 'نمایش'}</span>
            </button>
            {showFullText && (
              <Textarea
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                className="mt-3 min-h-[240px] text-[13px] leading-7"
                aria-label="ویرایش متن کامل خبر"
              />
            )}
            {showFullText && textDraft.trim() !== (item.fullText ?? '').trim() && (
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[12px] text-amber-700">متن تغییر کرده است — بعد از ذخیره، پردازش هوش مصنوعی به‌صورت خودکار اجرا می‌شود.</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setTextDraft(item.fullText ?? '')}>بازگردانی</Button>
                  <Button variant="outline" size="sm" onClick={() => submitText(true)} disabled={savingText || rewriting}>
                    {savingText || rewriting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} ذخیره و پردازش مجدد
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* فراخوان بازنویسی (متن هست ولی هنوز بازنویسی نشده) */}
      {savedText && !isRewritten && item.status !== 'approved' && !rewriting && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2 text-[13px] font-semibold">
              <Sparkles className="h-5 w-5 text-primary" aria-hidden />
              {englishMode
                ? 'متن کامل انگلیسی آماده است — ترجمه دقیق بدون بازنویسی انجام نشده است'
                : 'متن کامل آماده است — بازنویسی طبق مسترپرامپت تحریریه انجام نشده است'}
            </div>
            <Button size="sm" onClick={runRewrite} className="gap-1.5">
              <Sparkles className="h-4 w-4" /> شروع بازنویسی با هوش مصنوعی
            </Button>
          </CardContent>
        </Card>
      )}

      {/* نوار وضعیت بازنویسی */}
      {rewriting && (
        <div className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4" role="status" aria-live="polite">
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden />
          <div>
            <p className="text-[13px] font-bold">{englishMode ? 'در حال ترجمه دقیق خبر انگلیسی…' : 'در حال بازنویسی خبر با هوش مصنوعی…'}</p>
            <p className="text-[11px] text-muted-foreground">
              {englishMode
                ? 'خبر انگلیسی بدون بازنویسی و بدون کم یا زیاد کردن فقط ترجمه می‌شود؛ تیتر و لید و بدنه سر جای خودشان قرار می‌گیرند (۳۰ ثانیه تا ۲ دقیقه)'
                : 'متن کامل طبق مسترپرامپت پتروتایمز بازنویسی می‌شود؛ فیلدها به‌ترتیب پر خواهند شد (۳۰ ثانیه تا ۲ دقیقه)'}
            </p>
          </div>
        </div>
      )}

      {/* ── بخش محتوا ── */}
      {(isRewritten || savedText) && (
        <SectionCard
          title="بخش محتوا"
          subtitle="روتیتر، تیتر، لید، بدنه خبر، دسته‌بندی و برچسب‌ها توسط هوش مصنوعی پر می‌شوند — همه قابل ویرایش"
          icon={<PenLine className="h-4 w-4" aria-hidden />}
          action={
            isRewritten && !rewriting ? (
              <Button variant="ghost" size="sm" className="h-7 gap-1 text-[11px]" onClick={runRewrite}>
                <RefreshCw className="h-3 w-3" /> بازنویسی مجدد
              </Button>
            ) : undefined
          }
        >
          <FieldRow label="روتیتر" hint="۳ تا ۹ واژه — بالای تیتر" state={fillState.rotitle}>
            <Input value={fields.rotitle} onChange={(e) => setField('rotitle', e.target.value)} placeholder="روتیتر (در صورت ارزش خبری واقعی)" />
          </FieldRow>
          <FieldRow label="تیتر خبر" hint="۷ تا ۱۴ واژه — بدون اغراق و کلیک‌بیت" state={fillState.headline} required>
            <Input value={fields.headline} onChange={(e) => setField('headline', e.target.value)} placeholder="تیتر نهایی خبر" className="text-[15px] font-bold" />
          </FieldRow>
          <FieldRow
            label="لید خبر"
            hint="یک یا دو جمله — ۳۰ تا ۶۰ واژه — خلاصه اصل خبر با اعداد مهم، بدون مقدمه‌چینی"
            state={fillState.lead}
          >
            <Textarea
              value={fields.lead}
              onChange={(e) => setField('lead', e.target.value)}
              placeholder="لید خبر — خلاصه مهم‌ترین اطلاعات…"
              className="min-h-[100px] text-[14px] leading-7"
            />
          </FieldRow>
          <FieldRow
            label="بدنه خبر"
            hint="برای میان‌تیتر، خط را با «## » آغاز کنید — شروع استاندارد: «به گزارش پترو تایمز: …»"
            state={fillState.body}
            required
          >
            <Textarea
              value={fields.body}
              onChange={(e) => setField('body', e.target.value)}
              placeholder="بدنه کامل خبر…"
              className="min-h-[420px] text-[14px] leading-8"
            />
          </FieldRow>
          <div className="grid gap-4 md:grid-cols-2">
            <FieldRow label="دسته‌بندی" hint="تغییر دستی شما در بازنویسی‌های بعدی حفظ می‌شود" state={fillState.category}>
              <div className="space-y-2">
                <Input value={fields.category} onChange={(e) => setField('category', e.target.value)} placeholder="دسته‌بندی خبر — آزاد بنویسید یا از پیشنهادها انتخاب کنید" />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="دسته‌بندی‌های پیشنهادی">
                  {CATEGORY_SUGGESTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setField('category', c)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                        fields.category === c ? 'border-primary/40 bg-primary/10 font-medium text-primary' : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            </FieldRow>
            <FieldRow label="برچسب‌ها" hint="جداشده با ویرگول — ۵ تا ۱۰ مورد" state={fillState.tags}>
              <Input value={fields.tags} onChange={(e) => setField('tags', e.target.value)} placeholder="برچسب‌های خبر" />
            </FieldRow>
          </div>
        </SectionCard>
      )}

      {/* ── بخش سئو ── */}
      {(isRewritten || savedText) && (
        <SectionCard
          title="بخش سئو"
          subtitle="فقط عنوان متا، توضیحات متا و کلمات کلیدی توسط هوش مصنوعی پر می‌شوند"
          icon={<ShieldCheck className="h-4 w-4" aria-hidden />}
        >
          <FieldRow label="عنوان متا" hint="۴۵ تا ۶۵ کاراکتر — الگو: [عنوان] | پترو تایمز" state={fillState.metaTitle}>
            <>
              <Input value={fields.metaTitle} onChange={(e) => setField('metaTitle', e.target.value)} placeholder="عنوان متا (Meta Title)" />
              <CharCounter value={fields.metaTitle} ideal={[45, 65]} />
            </>
          </FieldRow>
          <FieldRow label="توضیحات متا" hint="۱۲۰ تا ۱۶۰ کاراکتر — اختصاصی هر خبر، بدون کپی لید" state={fillState.metaDescription}>
            <>
              <Textarea value={fields.metaDescription} onChange={(e) => setField('metaDescription', e.target.value)} placeholder="توضیحات متا (Meta Description)" className="min-h-[90px]" />
              <CharCounter value={fields.metaDescription} ideal={[120, 160]} />
            </>
          </FieldRow>
          <FieldRow label="کلمات کلیدی" hint="۸ تا ۱۵ مورد — جداشده با ویرگول، همیشه شامل پترو تایمز و PetroTimes" state={fillState.metaKeywords}>
            <Input value={fields.metaKeywords} onChange={(e) => setField('metaKeywords', e.target.value)} placeholder="کلمات کلیدی سئو" />
          </FieldRow>
          <Separator />
          <div className="grid gap-4 md:grid-cols-2">
            <FieldRow label="نامک (Slug)" hint="انگلیسی، حروف کوچک، با خط تیره">
              <Input value={fields.slug} onChange={(e) => setField('slug', e.target.value)} placeholder="english-slug" dir="ltr" className="text-left" />
            </FieldRow>
            <FieldRow label="کلمه کلیدی کانونی" hint="دقیق و تخصصی — نه کلی">
              <Input value={fields.focusKeyword} onChange={(e) => setField('focusKeyword', e.target.value)} placeholder="Focus Keyword" />
            </FieldRow>
          </div>
          {item.qualityScore !== null && (
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-[12px] text-muted-foreground">
              <ShieldCheck className="h-4 w-4" aria-hidden />
              امتیاز کنترل کیفیت AI: <b className="text-foreground">{faNum(item.qualityScore)}/۱۰۰</b>
              {item.aiNotes && <span className="line-clamp-1">— {item.aiNotes}</span>}
            </div>
          )}
        </SectionCard>
      )}

      {/* ── بخش نمایش در سایت ── */}
      {(isRewritten || savedText) && (
        <SectionCard
          title="بخش نمایش در سایت"
          subtitle="این بخش توسط هوش مصنوعی پر نمی‌شود — تصویر شاخص، الت تصویر و ویدیو را ادمین بارگذاری می‌کند"
          icon={<ImagePlus className="h-4 w-4" aria-hidden />}
        >
          <FieldRow label="تصویر شاخص" hint="PNG/JPG/WebP — حداکثر ۱۰ مگابایت">
            <div className="flex flex-wrap items-start gap-3">
              {fields.imageUrl ? (
                <div className="relative overflow-hidden rounded-lg border">
                  <img src={fields.imageUrl} alt={fields.imageAlt || 'تصویر شاخص خبر'} className="h-32 w-auto max-w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setField('imageUrl', '')}
                    className="absolute left-1 top-1 rounded-md bg-background/90 p-1.5 text-destructive shadow-sm hover:bg-background"
                    aria-label="حذف تصویر"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <label className="flex h-24 w-40 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-muted/40 text-[12px] text-muted-foreground transition-colors hover:bg-muted">
                  {uploading === 'image' ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                  {uploading === 'image' ? 'در حال آپلود…' : 'انتخاب تصویر'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) upload('image', f);
                      e.currentTarget.value = '';
                    }}
                    disabled={uploading !== null}
                    aria-label="آپلود تصویر شاخص"
                  />
                </label>
              )}
              <div className="min-w-[220px] flex-1 space-y-3">
                <Input
                  value={fields.imageUrl}
                  onChange={(e) => setField('imageUrl', e.target.value)}
                  placeholder="یا آدرس تصویر (URL) را دستی وارد کنید"
                  dir="ltr"
                  className="text-left text-[12px]"
                />
                <Input value={fields.imageAlt} onChange={(e) => setField('imageAlt', e.target.value)} placeholder="الت تصویر (متن جایگزین)" />
              </div>
            </div>
          </FieldRow>
          <FieldRow label="ویدیو" hint="لینک ویدیو (آپارات/یوتیوب/فایل mp4) یا آپلود مستقیم — حداکثر ۱۲۰ مگابایت">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1">
                <Video className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input value={fields.videoUrl} onChange={(e) => setField('videoUrl', e.target.value)} placeholder="آدرس ویدیو" dir="ltr" className="pr-9 text-left text-[12px]" />
              </div>
              <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-[12px] transition-colors hover:bg-accent">
                {uploading === 'video' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                {uploading === 'video' ? 'در حال آپلود…' : 'آپلود فایل ویدیو'}
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) upload('video', f);
                    e.currentTarget.value = '';
                  }}
                  disabled={uploading !== null}
                  aria-label="آپلود ویدیو"
                />
              </label>
            </div>
          </FieldRow>
        </SectionCard>
      )}

      {/* ── نوار عملیات چسبان ── */}
      <div ref={bottomRef} />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-3 px-4 py-3">
          <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
            <Badge variant="outline" className="text-[11px]">
              {statusLabel}
            </Badge>
            {dirty && <span className="text-amber-700">تغییرات ذخیره‌نشده</span>}
          </div>
          <div className="mr-auto flex flex-wrap items-center gap-2">
            {item.publishedPayload && (
              <Button variant="ghost" size="sm" className="h-9 gap-1.5 text-[12px]" onClick={() => setPayloadOpen(true)}>
                <Braces className="h-4 w-4" /> JSON پست
              </Button>
            )}
            {item.status === 'published' && forwardInfo && !forwardInfo.forwarded && (
              <Button
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 border-destructive/40 text-[12px] text-destructive hover:bg-destructive/10"
                onClick={publish}
                disabled={publishing}
                title={forwardInfo.forwardError || 'ارسال به endpoint سایت ناموفق بود — ارسال مجدد'}
              >
                {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                ارسال مجدد به سایت
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-9 gap-1.5 text-[12px]" onClick={save} disabled={saving || !dirty}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              ذخیره تغییرات
            </Button>
            <AlertDialog open={publishOpen} onOpenChange={setPublishOpen}>
              <AlertDialogTrigger asChild>
                <Button size="sm" className="h-9 gap-1.5 text-[12px]" disabled={!canPublish || publishing} title={canPublish ? 'ایجاد پست' : 'تیتر و بدنه باید تکمیل باشند'}>
                  {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                  ایجاد پست
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>ایجاد پست تأیید شود؟</AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-1.5 text-[13px] leading-6">
                      <p>پست با مشخصات زیر ساخته و payload استاندارد آن برای اتصال به سایت آماده می‌شود:</p>
                      <p>
                        <b>تیتر:</b> {fields.headline.slice(0, 60)}
                      </p>
                      <p>
                        <b>دسته‌بندی:</b> {fields.category || '—'} | <b>برچسب‌ها:</b> {faNum(fields.tags.split(/[،,]/).filter((x) => x.trim()).length)} مورد
                      </p>
                      {fields.imageUrl ? <p><b>تصویر شاخص:</b> دارد</p> : <p><b>تصویر شاخص:</b> ندارید — می‌توانید بعداً اضافه کنید</p>}
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>انصراف</AlertDialogCancel>
                  <AlertDialogAction onClick={publish} disabled={publishing} className="gap-1.5">
                    {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                    ایجاد پست
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </div>

      {/* ── دیالوگ payload پست ── */}
      <Dialog open={payloadOpen} onOpenChange={setPayloadOpen}>
        <DialogContent className="max-h-[80vh] max-w-2xl overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[15px]">
              <Braces className="h-4 w-4" aria-hidden /> payload استاندارد پست — آماده اتصال به سایت
            </DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-1 text-[12px] leading-5">
                <p>
                  این JSON را سایت مقصد می‌تواند مستقیم مصرف کند: <code dir="ltr" className="rounded bg-muted px-1">POST /api/newsroom/{item.id}/publish</code>
                </p>
                {forwardInfo && (
                  <p className={forwardInfo.forwarded ? 'text-emerald-700' : 'text-amber-700'}>
                    {forwardInfo.forwarded ? 'به endpoint سایت ارسال شد.' : `ارسال به سایت انجام نشد: ${forwardInfo.forwardError}`}
                  </p>
                )}
              </div>
            </DialogDescription>
          </DialogHeader>
          <div className="relative max-h-[46vh] overflow-auto rounded-lg border bg-muted/40 p-3">
            <pre dir="ltr" className="whitespace-pre-wrap text-left text-[11.5px] leading-5" style={{ fontFamily: 'monospace' }}>
              {lastPayload ? JSON.stringify(lastPayload, null, 2) : '—'}
            </pre>
            <Button
              variant="outline"
              size="sm"
              className="absolute left-2 top-2 h-7 gap-1 text-[11px]"
              onClick={() => {
                if (lastPayload) {
                  navigator.clipboard.writeText(JSON.stringify(lastPayload, null, 2)).then(
                    () => toast.success('JSON کپی شد'),
                    () => toast.error('کپی ناموفق بود'),
                  );
                }
              }}
            >
              <Copy className="h-3 w-3" /> کپی
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── زیرکامپوننت‌ها ──────────────────────────────────────────

function SectionCard({
  title,
  subtitle,
  icon,
  action,
  children,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title}>
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-[15px] font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">{icon}</span>
                {title}
              </h3>
              <p className="mt-1 pr-9 text-[12px] text-muted-foreground">{subtitle}</p>
            </div>
            {action}
          </div>
          <Separator />
          {children}
        </CardContent>
      </Card>
    </section>
  );
}

function FieldRow({
  label,
  hint,
  state,
  required,
  children,
}: {
  label: string;
  hint?: string;
  state?: FillState;
  required?: boolean;
  children: React.ReactNode;
}) {
  const filling = state === 'filling';
  const justFilled = state === 'filled';
  return (
    <div
      className={`space-y-1.5 rounded-lg p-1 transition-colors ${filling ? 'bg-primary/5' : justFilled ? 'bg-emerald-500/5' : ''}`}
      aria-busy={filling}
    >
      <div className="flex items-center gap-2">
        <Label className="text-[13px] font-semibold">
          {label}
          {required && <span className="text-destructive"> *</span>}
        </Label>
        {filling && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden />}
        {justFilled && <Sparkles className="h-3.5 w-3.5 text-emerald-600" aria-label="توسط هوش مصنوعی پر شد" />}
        {hint && <span className="text-[11px] text-muted-foreground">— {hint}</span>}
      </div>
      {filling ? (
        <div className="h-10 w-full animate-pulse rounded-md border bg-muted" />
      ) : (
        <div className={justFilled ? 'animate-in fade-in duration-300' : ''}>{children}</div>
      )}
    </div>
  );
}

function CharCounter({ value, ideal }: { value: string; ideal: [number, number] }) {
  const len = value.length;
  const ok = len >= ideal[0] && len <= ideal[1];
  return (
    <span className={`block text-left text-[11px] tabular-nums ${ok ? 'text-emerald-700' : len === 0 ? 'text-muted-foreground' : 'text-amber-700'}`} dir="ltr">
      {faNum(len)} / {faNum(ideal[0])}–{faNum(ideal[1])} کاراکتر
    </span>
  );
}
