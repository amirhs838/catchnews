'use client';

import { useMemo, useState } from 'react';
import { Search, RefreshCw, Square, SlidersHorizontal, ChevronDown, CalendarRange, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { TIME_RANGES, DEFAULT_RANGE } from '@/lib/news/timefilter';
import { faNum } from '@/lib/news/format-client';
import type { SearchRequest } from '@/lib/news/types';
import type { SourceRow } from './source-filter';

export interface SearchPanelValue {
  faKeyword: string;
  enKeyword: string;
  synonyms: string;
  exclude: string;
  timeRange: string;
  customStart: string; // yyyy-MM-ddTHH:mm به وقت تهران
  customEnd: string;
  matchMode: 'phrase' | 'all' | 'any';
  mode: 'quick' | 'deep';
  autoTranslate: boolean;
}

interface SearchPanelProps {
  value: SearchPanelValue;
  onChange: (v: SearchPanelValue) => void;
  selectedSources: SourceRow[];
  running: boolean;
  onSearch: () => void;
  onRefresh: () => void;
  onStop: () => void;
  hasResults: boolean;
}

/** تبدیل ورودی datetime-local (وقت تهران) به UTC ISO */
export function tehranLocalToUtcIso(local: string): string | null {
  if (!local) return null;
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return null;
  // تهران در سال ۲۰۲۲ به بعد بدون DST و آفست ثابت +03:30 است
  const isoGuess = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+03:30`;
  const d = new Date(isoGuess);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export function SearchPanel({ value, onChange, selectedSources, running, onSearch, onRefresh, onStop, hasResults }: SearchPanelProps) {
  const [openAdvanced, setOpenAdvanced] = useState(false);
  const patch = (p: Partial<SearchPanelValue>) => onChange({ ...value, ...p });

  const canSearch = useMemo(
    () => !running && (value.faKeyword.trim().length > 0 || value.enKeyword.trim().length > 0),
    [running, value.faKeyword, value.enKeyword],
  );

  return (
    <section className="rounded-xl border bg-card p-4 shadow-sm" aria-label="پنل جست‌وجو">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="kw-fa" className="text-[13px] font-medium">کلمه کلیدی فارسی</Label>
          <Input
            id="kw-fa"
            placeholder="مثال: قیمت نفت"
            dir="rtl"
            value={value.faKeyword}
            onChange={(e) => patch({ faKeyword: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && canSearch && onSearch()}
            className="h-10 bg-background"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="kw-en" className="text-[13px] font-medium">کلمه کلیدی انگلیسی</Label>
          <Input
            id="kw-en"
            placeholder="مثال: Crude Oil Prices"
            dir="ltr"
            value={value.enKeyword}
            onChange={(e) => patch({ enKeyword: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && canSearch && onSearch()}
            className="h-10 bg-background text-left"
          />
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <div className="space-y-1.5">
          <Label htmlFor="time-range" className="text-[13px] font-medium">بازه زمانی</Label>
          <Select value={value.timeRange} onValueChange={(v) => patch({ timeRange: v })}>
            <SelectTrigger id="time-range" className="h-10 w-full bg-background" aria-label="انتخاب بازه زمانی">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl" className="max-h-72">
              {TIME_RANGES.map((r) => (
                <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="match-mode" className="text-[13px] font-medium">نوع جست‌وجو</Label>
          <Select value={value.matchMode} onValueChange={(v) => patch({ matchMode: v as SearchPanelValue['matchMode'] })}>
            <SelectTrigger id="match-mode" className="h-10 w-full bg-background" aria-label="نوع جست‌وجو">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="phrase">عین عبارت</SelectItem>
              <SelectItem value="all">تمام کلمات</SelectItem>
              <SelectItem value="any">حداقل یکی از کلمات</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end gap-2">
          {running ? (
            <Button variant="destructive" className="h-10 gap-2" onClick={onStop} aria-label="توقف جست‌وجو">
              <Square className="h-4 w-4" /> توقف
            </Button>
          ) : (
            <Button className="h-10 gap-2 px-6" onClick={onSearch} disabled={!canSearch} aria-label="جست‌وجو">
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} جست‌وجو
            </Button>
          )}
          {hasResults && !running && (
            <Button variant="outline" className="h-10 gap-2" onClick={onRefresh} aria-label="به‌روزرسانی نتایج">
              <RefreshCw className="h-4 w-4" /> به‌روزرسانی
            </Button>
          )}
        </div>
      </div>

      {/* بازه سفارشی */}
      {value.timeRange === 'custom' && (
        <div className="mt-3 grid gap-3 rounded-lg border border-dashed bg-muted/40 p-3 md:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="custom-start" className="flex items-center gap-1 text-[12px] text-muted-foreground">
              <CalendarRange className="h-3 w-3" /> از تاریخ و ساعت (وقت تهران)
            </Label>
            <Input
              id="custom-start"
              type="datetime-local"
              dir="ltr"
              className="h-9 bg-background text-left"
              value={value.customStart}
              onChange={(e) => patch({ customStart: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="custom-end" className="flex items-center gap-1 text-[12px] text-muted-foreground">
              <CalendarRange className="h-3 w-3" /> تا تاریخ و ساعت (وقت تهران)
            </Label>
            <Input
              id="custom-end"
              type="datetime-local"
              dir="ltr"
              className="h-9 bg-background text-left"
              value={value.customEnd}
              onChange={(e) => patch({ customEnd: e.target.value })}
            />
          </div>
        </div>
      )}

      {/* تنظیمات پیشرفته */}
      <Collapsible open={openAdvanced} onOpenChange={setOpenAdvanced} className="mt-2">
        <div className="flex items-center justify-between">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" aria-expanded={openAdvanced}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> تنظیمات پیشرفته
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${openAdvanced ? 'rotate-180' : ''}`} />
            </Button>
          </CollapsibleTrigger>
          <div className="flex items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted-foreground" htmlFor="translate-switch">
              <Switch id="translate-switch" checked={value.autoTranslate} onCheckedChange={(v) => patch({ autoTranslate: v })} />
              ترجمه خودکار (اختیاری)
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[12px] text-muted-foreground" htmlFor="deep-switch">
              <Switch id="deep-switch" checked={value.mode === 'deep'} onCheckedChange={(v) => patch({ mode: v ? 'deep' : 'quick' })} />
              جست‌وجوی عمیق
            </label>
          </div>
        </div>
        <CollapsibleContent className="mt-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="synonyms" className="text-[13px] font-medium">مترادف‌ها (با ویرگول جدا کنید)</Label>
              <Input
                id="synonyms"
                placeholder="مثال: Oil Refinery، پالایشگاه نفت"
                value={value.synonyms}
                onChange={(e) => patch({ synonyms: e.target.value })}
                className="h-9 bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exclude" className="text-[13px] font-medium">کلمات مستثنی‌شده</Label>
              <Input
                id="exclude"
                placeholder="مثال: بازی"
                value={value.exclude}
                onChange={(e) => patch({ exclude: e.target.value })}
                className="h-9 bg-background"
              />
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <Separator className="my-3" />
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground">
        <span>رسانه‌های انتخاب‌شده:</span>
        <Badge variant="secondary" className="font-semibold">{faNum(selectedSources.length)} رسانه</Badge>
        {selectedSources.length < 19 && <span className="text-amber-600">همه رسانه‌ها به‌صورت پیش‌فرض فعال‌اند</span>}
      </div>
    </section>
  );
}
