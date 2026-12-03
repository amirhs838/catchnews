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
import { Textarea } from '@/components/ui/textarea';
import {
  Send,
  Bot,
  Inbox,
  Loader2,
  RefreshCw,
  Play,
  FileText,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { faNum, formatArticleTime } from '@/lib/news/format-client';

// ─────────────────────────────────────────────
// اتصال به تلگرام
// ─────────────────────────────────────────────
interface TelegramSettingsDTO {
  configured: boolean;
  botTokenMasked: string;
  hasToken: boolean;
  chatId: string;
  chatIds: string[];
  threadId: number | null;
  groupName: string;
  allowedUserIds: number[];
  autoSend: boolean;
  status: string;
  statusMessage: string;
  botUsername: string | null;
}

export function TelegramDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [meta, setMeta] = useState<TelegramSettingsDTO | null>(null);
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [chatIds, setChatIds] = useState('');
  const [threadId, setThreadId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [allowedUserIds, setAllowedUserIds] = useState('');
  const [autoSend, setAutoSend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  const load = useCallback(() => {
    if (!open) return;
    fetch('/api/telegram/settings')
      .then((r) => r.json())
      .then((d: TelegramSettingsDTO) => {
        setMeta(d);
        setChatId(d.chatId ?? '');
        setChatIds(Array.isArray(d.chatIds) && d.chatIds.length > 0 ? d.chatIds.join('\n') : '');
        setThreadId(d.threadId != null ? String(d.threadId) : '');
        setGroupName(d.groupName ?? '');
        setAllowedUserIds(Array.isArray(d.allowedUserIds) ? d.allowedUserIds.join(', ') : '');
        setAutoSend(d.autoSend !== false);
        setToken('');
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        chatId,
        chatIds,
        threadId,
        groupName,
        allowedUserIds,
        autoSend,
      };
      if (token.trim() !== '') payload.botToken = token.trim();
      const res = await fetch('/api/telegram/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success('تنظیمات تلگرام ذخیره شد');
        load();
      } else {
        toast.error('خطا در ذخیره تنظیمات تلگرام');
      }
    } catch {
      toast.error('خطا در ذخیره تنظیمات تلگرام');
    }
    setBusy(false);
  };

  const test = async (kind: 'connection' | 'message') => {
    setTesting(true);
    try {
      const res = await fetch('/api/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const data = await res.json();
      if (data.ok) {
        toast.success(
          kind === 'message'
            ? 'پیام آزمایشی به گروه ارسال شد'
            : `اتصال موفق — ربات @${data.username ?? ''}`,
        );
      } else {
        toast.error(data.error || 'تست ناموفق بود');
      }
      load();
    } catch {
      toast.error('خطا در تست اتصال');
    }
    setTesting(false);
  };

  const status = meta?.status ?? 'untested';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]"><Send className="h-4 w-4" /> اتصال به تلگرام</DialogTitle>
          <DialogDescription className="text-[12px]">
            تنظیمات ربات و گروه مقصد برای ارسال اخبار و دریافت تصمیم‌های سردبیر
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2">
          <span
            className={`inline-block h-2 w-2 rounded-full ${status === 'ok' ? 'bg-emerald-500' : status === 'error' ? 'bg-red-500' : 'bg-zinc-400'}`}
            aria-hidden
          />
          <div className="flex-1 text-[12px]">
            {status === 'ok'
              ? 'اتصال تلگرام برقرار است'
              : status === 'error'
                ? 'اتصال تلگرام برقرار نیست'
                : 'اتصال تلگرام آزمایش نشده است'}
            {meta?.statusMessage ? ` — ${meta.statusMessage}` : ''}
          </div>
          {meta?.botUsername && (
            <span dir="ltr" className="text-[10px] text-muted-foreground">@{meta.botUsername}</span>
          )}
        </div>

        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="tg-token" className="text-[12px]">Bot Token</Label>
              {meta?.hasToken && (
                <span dir="ltr" className="text-[10px] text-muted-foreground">{meta.botTokenMasked}</span>
              )}
            </div>
            <Input
              id="tg-token"
              dir="ltr"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="فقط اگر تغییر می‌دهید وارد کنید"
              className="h-9 bg-background text-left"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="tg-chat" className="text-[12px]">Chat ID</Label>
              <Input
                id="tg-chat"
                dir="ltr"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                placeholder="مثال: -1001234567890"
                className="h-9 bg-background text-left"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tg-thread" className="text-[12px]">Thread ID (اختیاری)</Label>
              <Input
                id="tg-thread"
                dir="ltr"
                inputMode="numeric"
                value={threadId}
                onChange={(e) => setThreadId(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="مثال: 12"
                className="h-9 bg-background text-left"
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="tg-chats" className="text-[12px]">Chat ID های بیشتر (ارسال همزمان به چند نفر)</Label>
            <Textarea
              id="tg-chats"
              dir="ltr"
              value={chatIds}
              onChange={(e) => setChatIds(e.target.value)}
              placeholder={"هر خط یک Chat ID:\n123456789\n-1001234567890"}
              className="min-h-[64px] bg-background text-left font-mono text-[12px]"
            />
            <p className="text-[10px] leading-4 text-muted-foreground">
              هر خبر جدید به چت اصلی و همه این چت‌ها همزمان ارسال می‌شود؛ مالک هر چت می‌تواند روی خبر خودش تصمیم بگیرد. برای حذف، خط را پاک کنید.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="tg-group" className="text-[12px]">نام گروه</Label>
              <Input
                id="tg-group"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="مثال: تحریریه پتروتایمز"
                className="h-9 bg-background"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tg-ids" className="text-[12px]">شناسه‌های مجاز برای تأیید (اختیاری)</Label>
              <Input
                id="tg-ids"
                dir="ltr"
                value={allowedUserIds}
                onChange={(e) => setAllowedUserIds(e.target.value)}
                placeholder="خالی = مالک چت‌های مقصد"
                className="h-9 bg-background text-left"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2">
            <div className="space-y-0.5">
              <Label htmlFor="tg-auto" className="text-[12px]">ارسال خودکار</Label>
              <p className="text-[10px] text-muted-foreground">اخبار مطابق پایش‌ها بدون تأخیر به گروه ارسال می‌شود</p>
            </div>
            <Switch id="tg-auto" checked={autoSend} onCheckedChange={setAutoSend} aria-label="ارسال خودکار" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={busy} className="gap-1.5">
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} ذخیره تنظیمات
          </Button>
          <Button variant="outline" onClick={() => test('connection')} disabled={testing}>تست اتصال</Button>
          <Button variant="outline" onClick={() => test('message')} disabled={testing}>ارسال پیام آزمایشی</Button>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          <p className="text-[11px] leading-5 text-amber-800 dark:text-amber-300">
            کلید ربات فقط در سرور ذخیره می‌شود و به مرورگر کامل ارسال نمی‌شود.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────
// تنظیمات هوش مصنوعی (OpenRouter)
// ─────────────────────────────────────────────
interface AiSettingsDTO {
  configured: boolean;
  hasApiKey: boolean;
  apiKeyMasked: string;
  modelId: string;
  fallbackModelId: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  retries: number;
  dailyCapUsd: number;
  monthlyCapUsd: number;
  usageTodayUsd: number;
  usageMonthUsd: number;
}

interface AiModel {
  id: string;
  name: string;
  promptPrice: number;
  completionPrice: number;
}

interface PromptDTO {
  content: string;
  isDefault: boolean;
  versions: { id: number; version: number; createdAt: string }[];
}

interface AiTestResult {
  sample: string;
  model: string;
  durationMs: number;
}

const numOr = (v: string, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
};

export function AiDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [meta, setMeta] = useState<AiSettingsDTO | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState('');
  const [fallbackModelId, setFallbackModelId] = useState('');
  const [temperature, setTemperature] = useState('0.3');
  const [maxTokens, setMaxTokens] = useState('2500');
  const [timeoutMs, setTimeoutMs] = useState('120000');
  const [retries, setRetries] = useState('2');
  const [dailyCapUsd, setDailyCapUsd] = useState('5');
  const [monthlyCapUsd, setMonthlyCapUsd] = useState('50');
  const [models, setModels] = useState<AiModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [prompt, setPrompt] = useState<PromptDTO | null>(null);
  const [promptContent, setPromptContent] = useState('');
  const [promptBusy, setPromptBusy] = useState(false);

  const load = useCallback(() => {
    if (!open) return;
    fetch('/api/ai/settings')
      .then((r) => r.json())
      .then((d: AiSettingsDTO) => {
        setMeta(d);
        setModelId(d.modelId ?? '');
        setFallbackModelId(d.fallbackModelId ?? '');
        setTemperature(String(d.temperature ?? 0.3));
        setMaxTokens(String(d.maxTokens ?? 2500));
        setTimeoutMs(String(d.timeoutMs ?? 120000));
        setRetries(String(d.retries ?? 2));
        setDailyCapUsd(String(d.dailyCapUsd ?? 5));
        setMonthlyCapUsd(String(d.monthlyCapUsd ?? 50));
        setApiKey('');
      })
      .catch(() => {});
    fetch('/api/prompt')
      .then((r) => r.json())
      .then((d: PromptDTO) => {
        setPrompt(d);
        setPromptContent(d.content ?? '');
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    load();
  }, [load]);

  const loadModels = async () => {
    setLoadingModels(true);
    try {
      const res = await fetch('/api/ai/models');
      const data = await res.json();
      if (data.models?.length > 0) {
        setModels(data.models as AiModel[]);
        toast.success(`${faNum(data.models.length)} مدل دریافت شد`);
      } else {
        toast.error(data.error || 'دریافت فهرست مدل‌ها ناموفق بود');
      }
    } catch {
      toast.error('دریافت فهرست مدل‌ها ناموفق بود');
    }
    setLoadingModels(false);
  };

  const save = async () => {
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        modelId: modelId.trim(),
        fallbackModelId,
        temperature: numOr(temperature, 0.3),
        maxTokens: numOr(maxTokens, 2500),
        timeoutMs: numOr(timeoutMs, 120000),
        retries: numOr(retries, 2),
        dailyCapUsd: numOr(dailyCapUsd, 5),
        monthlyCapUsd: numOr(monthlyCapUsd, 50),
      };
      if (apiKey.trim() !== '') payload.apiKey = apiKey.trim();
      const res = await fetch('/api/ai/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success('تنظیمات هوش مصنوعی ذخیره شد');
        setTestResult(null);
        load();
      } else {
        toast.error('خطا در ذخیره تنظیمات');
      }
    } catch {
      toast.error('خطا در ذخیره تنظیمات');
    }
    setBusy(false);
  };

  const test = async () => {
    setTesting(true);
    try {
      const res = await fetch('/api/ai/test', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        setTestResult({ sample: data.sample, model: data.model, durationMs: data.durationMs });
        toast.success(`تست موفق — پاسخ در ${faNum(data.durationMs)} میلی‌ثانیه`);
      } else {
        setTestResult(null);
        toast.error(data.error || 'تست ناموفق بود');
      }
    } catch {
      toast.error('خطا در تست اتصال');
    }
    setTesting(false);
  };

  const savePrompt = async () => {
    if (!promptContent.trim()) {
      toast.error('متن پرامپت خالی است');
      return;
    }
    setPromptBusy(true);
    try {
      const res = await fetch('/api/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: promptContent }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`نسخه جدید پرامپت ذخیره شد — نسخه ${faNum(data.version ?? '')}`);
        load();
      } else {
        toast.error(data.error || 'خطا در ذخیره پرامپت');
      }
    } catch {
      toast.error('خطا در ذخیره پرامپت');
    }
    setPromptBusy(false);
  };

  const resetPrompt = async () => {
    setPromptBusy(true);
    try {
      const res = await fetch('/api/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset: true }),
      });
      if (res.ok) {
        toast.success('پرامپت به نسخه پیش‌فرض بازگشت');
        load();
      } else {
        toast.error('خطا در بازگشت به پیش‌فرض');
      }
    } catch {
      toast.error('خطا در بازگشت به پیش‌فرض');
    }
    setPromptBusy(false);
  };

  const isFreeModel = (id: string) => {
    const m = models.find((x) => x.id === id);
    return !!m && m.promptPrice === 0 && m.completionPrice === 0;
  };
  const currentModelFree = modelId.trim() !== '' && isFreeModel(modelId.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]"><Bot className="h-4 w-4" /> تنظیمات هوش مصنوعی</DialogTitle>
          <DialogDescription className="text-[12px]">اتصال به OpenRouter، انتخاب مدل و ویرایش پرامپت سیستمی تحریریه</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
          <span>
            مصرف امروز: <b className="text-foreground">{faNum(meta?.usageTodayUsd ?? 0)}</b> دلار
          </span>
          <span>
            مصرف این ماه: <b className="text-foreground">{faNum(meta?.usageMonthUsd ?? 0)}</b> دلار
          </span>
          <span>
            سقف روزانه: {faNum(meta?.dailyCapUsd ?? 0)} دلار
          </span>
          <span>
            سقف ماهانه: {faNum(meta?.monthlyCapUsd ?? 0)} دلار
          </span>
          {meta && (
            <Badge variant={meta.configured ? 'secondary' : 'outline'} className="text-[9px]">
              {meta.configured ? 'پیکربندی‌شده' : 'پیکربندی نشده'}
            </Badge>
          )}
        </div>

        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="ai-key" className="text-[12px]">کلید OpenRouter API</Label>
              {meta?.hasApiKey && (
                <span dir="ltr" className="text-[10px] text-muted-foreground">{meta.apiKeyMasked}</span>
              )}
            </div>
            <Input
              id="ai-key"
              dir="ltr"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="فقط اگر تغییر می‌دهید وارد کنید"
              className="h-9 bg-background text-left"
            />
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <Label htmlFor="ai-model" className="text-[12px]">شناسه مدل</Label>
                {currentModelFree && <Badge variant="secondary" className="text-[9px]">رایگان</Badge>}
              </div>
              <Input
                id="ai-model"
                dir="ltr"
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                placeholder="provider/model-id"
                className="h-9 bg-background text-left"
              />
            </div>
            <Button variant="outline" onClick={loadModels} disabled={loadingModels} className="h-9 gap-1.5">
              {loadingModels ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} دریافت مدل‌ها
            </Button>
          </div>

          {models.length > 0 && (
            <select
              aria-label="انتخاب مدل از فهرست"
              value=""
              onChange={(e) => {
                if (e.target.value) setModelId(e.target.value);
              }}
              className="h-9 w-full rounded-md border bg-background px-2 text-[13px]"
            >
              <option value="">انتخاب از فهرست {faNum(models.length)} مدل (رایگان‌ها در اولویت)</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}{m.promptPrice === 0 && m.completionPrice === 0 ? ' — رایگان' : ''}
                </option>
              ))}
            </select>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="ai-fallback" className="text-[12px]">مدل جایگزین</Label>
              <select
                id="ai-fallback"
                value={fallbackModelId}
                onChange={(e) => setFallbackModelId(e.target.value)}
                className="h-9 w-full rounded-md border bg-background px-2 text-[13px]"
              >
                <option value="">— بدون جایگزین —</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}{m.promptPrice === 0 && m.completionPrice === 0 ? ' — رایگان' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-temp" className="text-[12px]">Temperature</Label>
              <Input
                id="ai-temp"
                type="number"
                step="0.1"
                min={0}
                max={2}
                dir="ltr"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className="h-9 bg-background text-left"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-maxtok" className="text-[12px]">حداکثر توکن خروجی</Label>
              <Input
                id="ai-maxtok"
                type="number"
                min={200}
                max={16000}
                dir="ltr"
                value={maxTokens}
                onChange={(e) => setMaxTokens(e.target.value)}
                className="h-9 bg-background text-left"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-timeout" className="text-[12px]">مهلت درخواست (میلی‌ثانیه)</Label>
              <Input
                id="ai-timeout"
                type="number"
                min={10000}
                max={300000}
                step="1000"
                dir="ltr"
                value={timeoutMs}
                onChange={(e) => setTimeoutMs(e.target.value)}
                className="h-9 bg-background text-left"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-retry" className="text-[12px]">تعداد Retry</Label>
              <Input
                id="ai-retry"
                type="number"
                min={0}
                max={5}
                dir="ltr"
                value={retries}
                onChange={(e) => setRetries(e.target.value)}
                className="h-9 bg-background text-left"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-capd" className="text-[12px]">سقف روزانه (دلار)</Label>
              <Input
                id="ai-capd"
                type="number"
                min={0}
                step="0.5"
                dir="ltr"
                value={dailyCapUsd}
                onChange={(e) => setDailyCapUsd(e.target.value)}
                className="h-9 bg-background text-left"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-capm" className="text-[12px]">سقف ماهانه (دلار)</Label>
              <Input
                id="ai-capm"
                type="number"
                min={0}
                step="0.5"
                dir="ltr"
                value={monthlyCapUsd}
                onChange={(e) => setMonthlyCapUsd(e.target.value)}
                className="h-9 bg-background text-left"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={save} disabled={busy} className="gap-1.5">
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} ذخیره تنظیمات
            </Button>
            <Button variant="outline" onClick={test} disabled={testing}>تست اتصال</Button>
          </div>

          {testResult && (
            <div className="rounded-lg border bg-background p-3">
              <p className="text-[10px] text-muted-foreground" dir="ltr">
                {testResult.model} — {faNum(testResult.durationMs)}ms
              </p>
              <p className="mt-1 text-[12px] leading-5">{testResult.sample}</p>
            </div>
          )}
        </div>

        <Separator />

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-semibold">پرامپت سیستمی تحریریه</h3>
            <Badge variant="outline" className="text-[9px]">{faNum(prompt?.versions?.length ?? 0)} نسخه</Badge>
            {prompt?.isDefault && <span className="text-[10px] text-muted-foreground">نسخه پیش‌فرض فعال است</span>}
          </div>
          <Textarea
            rows={8}
            dir="rtl"
            value={promptContent}
            onChange={(e) => setPromptContent(e.target.value)}
            className="bg-background text-[12px] leading-5"
            aria-label="متن پرامپت سیستمی"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={savePrompt} disabled={promptBusy} className="gap-1.5">
              {promptBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} ذخیره نسخه جدید
            </Button>
            <Button size="sm" variant="outline" onClick={resetPrompt} disabled={promptBusy}>بازگشت به پیش‌فرض</Button>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          <p className="text-[11px] leading-5 text-amber-800 dark:text-amber-300">
            هوش مصنوعی فقط پس از تأیید سردبیر در تلگرام فراخوانی می‌شود؛ پایش و جست‌وجو به آن وابسته نیستند.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────
// صف تحریریه
// ─────────────────────────────────────────────
interface QueueOutput {
  id: number;
  fileName: string;
  qualityScore: number | null;
  createdAt: string;
}

interface QueueItem {
  id: number;
  state: string;
  statusNote: string | null;
  keywords: string[];
  title: string;
  titlePersian: string | null;
  sourceId: string;
  sourceName: string | null;
  url: string;
  publishedAtUtc: string | null;
  sentAt: string;
  decidedAt: string | null;
  approvedBy: string | null;
  rejectedBy: string | null;
  baseline: boolean;
  outputs: QueueOutput[];
}

interface EditorialSummary {
  scheduler: { running: boolean; ticking: boolean };
  sentToTelegram: number;
  approved: number;
  rejected: number;
  edited: number;
  ai: { requests: number; totalTokens: number; costUsd: number; avgDurationMs: number };
}

const STATE_ORDER = [
  'PENDING_REVIEW',
  'SENT_TO_TELEGRAM',
  'APPROVED',
  'QUEUED_FOR_AI',
  'AI_PROCESSING',
  'EDITORIAL_REVIEW',
  'EDITORIAL_HOLD',
  'QUALITY_CHECK',
  'FILE_GENERATED',
  'DELIVERED',
  'FAILED',
  'BASELINE',
];

const STATE_LABELS: Record<string, string> = {
  SENT_TO_TELEGRAM: 'در انتظار تصمیم',
  PENDING_REVIEW: 'در انتظار تصمیم',
  APPROVED: 'تأییدشده',
  REJECTED: 'ردشده',
  QUEUED_FOR_AI: 'در پردازش',
  AI_PROCESSING: 'در پردازش',
  EDITORIAL_HOLD: 'متوقف (سیاست)',
  EDITORIAL_REVIEW: 'بررسی منبع',
  FILE_GENERATED: 'فایل تولیدشده',
  DELIVERED: 'فایل تولیدشده',
  FAILED: 'خطا',
  BASELINE: 'پایه',
  QUALITY_CHECK: 'کنترل کیفیت',
};

function stateBadgeVariant(state: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (state === 'FAILED' || state === 'REJECTED') return 'destructive';
  if (state === 'DELIVERED' || state === 'FILE_GENERATED') return 'secondary';
  if (state === 'BASELINE') return 'outline';
  return 'default';
}

export function EditorialQueueDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [summary, setSummary] = useState<EditorialSummary | null>(null);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (!open) return;
    fetch(`/api/editorial/queue?state=${encodeURIComponent(filter)}`)
      .then((r) => r.json())
      .then((d) => {
        setItems(d.items ?? []);
        setStats(d.stats ?? {});
      })
      .catch(() => {});
    fetch('/api/editorial/stats')
      .then((r) => r.json())
      .then((d) => setSummary(d))
      .catch(() => {});
  }, [open, filter]);

  useEffect(() => {
    if (!open) return;
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  const runQueue = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/editorial/run', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        toast.success(`صف پردازش اجرا شد — ${faNum(data.processed ?? 0)} مورد پردازش شد`);
      } else {
        toast.error(data.error || 'خطا در اجرای صف');
      }
      load();
    } catch {
      toast.error('خطا در اجرای صف');
    }
    setBusy(false);
  };

  const total = Object.values(stats).reduce((s, n) => s + n, 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]"><Inbox className="h-4 w-4" /> صف تحریریه</DialogTitle>
          <DialogDescription className="text-[12px]">
            پیگیری اخبار ارسال‌شده به تلگرام، تصمیم‌های سردبیر و فایل‌های تولیدشده
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span
              className={`inline-block h-2 w-2 rounded-full ${summary?.scheduler?.running ? 'bg-emerald-500' : 'bg-red-500'}`}
              aria-hidden
            />
            {summary?.scheduler?.running ? 'زمان‌بند فعال' : 'زمان‌بند غیرفعال'}
          </span>
          <span>ارسال‌شده: <b className="text-foreground">{faNum(summary?.sentToTelegram ?? 0)}</b></span>
          <span>تأییدشده: <b className="text-foreground">{faNum(summary?.approved ?? 0)}</b></span>
          <span>ردشده: <b className="text-foreground">{faNum(summary?.rejected ?? 0)}</b></span>
          <span>فایل تولیدشده: <b className="text-foreground">{faNum(summary?.edited ?? 0)}</b></span>
          <span>هزینه AI: <b className="text-foreground">{faNum(summary?.ai?.costUsd ?? 0)}</b> دلار</span>
          <Button variant="outline" size="sm" className="mr-auto h-7 gap-1 px-2 text-[10px]" onClick={runQueue} disabled={busy}>
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />} اجرای صف پردازش
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="فیلتر وضعیت"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-8 w-44 rounded-md border bg-background px-2 text-[12px]"
          >
            <option value="all">همه وضعیت‌ها</option>
            {STATE_ORDER.filter((s) => (stats[s] ?? 0) > 0).map((s) => (
              <option key={s} value={s}>{STATE_LABELS[s] ?? s}</option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-1.5">
            {STATE_ORDER.filter((s) => (stats[s] ?? 0) > 0).map((s) => (
              <Badge key={s} variant={stateBadgeVariant(s)} className="text-[9px]">
                {STATE_LABELS[s] ?? s} {faNum(stats[s])}
              </Badge>
            ))}
            {total === 0 && <span className="text-[10px] text-muted-foreground">صف خالی است</span>}
          </div>
        </div>

        <ScrollArea className="max-h-[60vh] news-scroll -mx-1">
          <div className="space-y-1.5 px-1">
            {items.length === 0 && (
              <p className="py-8 text-center text-[13px] text-muted-foreground">هیچ موردی در این وضعیت یافت نشد</p>
            )}
            {items.map((d) => (
              <div key={d.id} className={`rounded-lg border px-3 py-2 ${d.baseline ? 'opacity-70' : ''}`}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`text-[13px] font-medium leading-5 hover:text-primary ${d.baseline ? 'text-muted-foreground' : ''}`}
                    >
                      {d.titlePersian || d.title}
                    </a>
                    <p className="mt-0.5 text-[10px] leading-4 text-muted-foreground">
                      {d.sourceId}
                      {d.keywords.length > 0 ? ` • ${d.keywords.join(' | ')}` : ''}
                      {' • انتشار: '}
                      {d.publishedAtUtc ? formatArticleTime({ publishedAtUtc: d.publishedAtUtc, dateOnly: null }) : 'نامشخص'}
                    </p>
                    {d.statusNote && <p className="mt-0.5 text-[10px] leading-4 text-muted-foreground/80">یادداشت: {d.statusNote}</p>}
                    {d.approvedBy && <p className="mt-0.5 text-[10px] text-emerald-700 dark:text-emerald-400">تأییدکننده: {d.approvedBy}</p>}
                    {d.rejectedBy && <p className="mt-0.5 text-[10px] text-red-700 dark:text-red-400">ردکننده: {d.rejectedBy}</p>}
                    {d.outputs.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {d.outputs.map((o) => (
                          <a
                            key={o.id}
                            href={`/api/editorial/output/${o.id}`}
                            download
                            className="flex items-center gap-1 rounded-md border bg-muted/40 px-2 py-1 text-[10px] hover:bg-muted"
                          >
                            <FileText className="h-3 w-3" />
                            <span dir="ltr">{o.fileName}</span>
                            {o.qualityScore != null ? ` — امتیاز کیفیت: ${faNum(o.qualityScore)}` : ''}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                  <Badge variant={stateBadgeVariant(d.state)} className="shrink-0 text-[9px]">
                    {d.baseline ? 'پایه — ارسال نشد' : STATE_LABELS[d.state] ?? d.state}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
