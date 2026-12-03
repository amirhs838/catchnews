'use client';

// ─────────────────────────────────────────────────────────────
// SourceDialog — مدیریت رسانه‌ها (افزودن / حذف / فعال‌سازی)
// رسانه‌های پیش‌فرض فقط غیرفعال می‌شوند؛ رسانه‌های سفارشی حذف‌شدنی‌اند.
// هر رسانه بدون RSS هم جست‌وجو می‌شود (SearXNG + news-sitemap).
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { faNum } from '@/lib/news/format-client';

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

export function SourceDialog({ open, onOpenChange, onChanged }: { open: boolean; onOpenChange: (v: boolean) => void; onChanged?: () => void }) {
  const [items, setItems] = useState<SourceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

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

  useEffect(() => {
    if (open) load();
  }, [open, load]);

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

  const faCount = items.filter((s) => s.language === 'fa').length;
  const enCount = items.filter((s) => s.language === 'en').length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-[15px]">مدیریت رسانه‌ها</DialogTitle>
          <DialogDescription className="text-[12px]">
            رسانه‌ها را اضافه یا کم کنید. هر رسانه حتی بدون RSS از سه مسیر جست‌وجو می‌شود (موتور جست‌وجو + Bing News + سایت‌مپ خبر).
          </DialogDescription>
        </DialogHeader>

        {/* فرم افزودن */}
        <div className="rounded-lg border bg-muted/30 p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold">
            <Plus className="h-3.5 w-3.5" />
            افزودن رسانه جدید
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
          <Button onClick={addSource} disabled={adding} size="sm" className="w-full h-8 text-[13px]">
            {adding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            افزودن به رجیستری
          </Button>
        </div>

        {/* فهرست رسانه‌ها */}
        <div className="flex items-center justify-between text-[12px] text-muted-foreground pt-1">
          <span>
            {faNum(items.length)} رسانه — {faNum(faCount)} فارسی / {faNum(enCount)} خارجی
          </span>
          <Button variant="ghost" size="sm" className="h-7 text-[12px] px-2" onClick={load} disabled={loading}>
            {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            بروزرسانی
          </Button>
        </div>

        <ScrollArea className="flex-1 min-h-0 max-h-[42vh] news-scroll -mx-1 px-1">
          <div className="space-y-1.5 pb-2">
            {items.map((s) => (
              <div key={s.id} className="flex items-center gap-2 rounded-lg border p-2.5">
                <img src={s.logo} alt="" className="h-6 w-6 rounded-full border shrink-0" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[13px] font-medium truncate">{s.nameFa}</span>
                    <Badge variant="outline" className="text-[9px] px-1 py-0">{s.language === 'fa' ? 'فارسی' : 'خارجی'}</Badge>
                    {s.custom && (
                      <Badge variant="secondary" className="text-[9px] px-1 py-0">سفارشی</Badge>
                    )}
                    {s.lastStatus && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                        <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[s.lastStatus] ?? 'bg-zinc-400'}`} />
                        {STATUS_LABEL[s.lastStatus] ?? s.lastStatus}
                      </span>
                    )}
                  </div>
                  <div dir="ltr" className="text-[10px] text-muted-foreground text-left truncate">{s.domain}{s.rssUrl ? ' · RSS' : ''}</div>
                </div>
                <Switch checked={s.enabled} onCheckedChange={(v) => toggleEnabled(s, v)} disabled={busyId === s.id} />
                {s.custom && (
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-600 shrink-0" onClick={() => removeSource(s)} disabled={busyId === s.id} aria-label={`حذف ${s.nameFa}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            ))}
            {!loading && items.length === 0 && <div className="text-center text-[12px] text-muted-foreground py-6">رسانه‌ای یافت نشد</div>}
          </div>
        </ScrollArea>

        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-2.5 text-[11px] leading-5 text-amber-800 dark:text-amber-200">
          رسانه‌های پیش‌فرض قابل حذف نیستند اما می‌توانید غیرفعالشان کنید. رسانه غیرفعال از جست‌وجو و پایش حذف می‌شود. افزودن RSS اختیاری است — بدون RSS هم رسانه از سایت‌مپ خبر و موتورهای جست‌وجو پوشش داده می‌شود.
        </div>
      </DialogContent>
    </Dialog>
  );
}
