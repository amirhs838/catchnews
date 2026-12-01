'use client';

import { useMemo, useState } from 'react';
import { Globe2, Filter, MapPin, TrendingUp, Layers } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { faNum } from '@/lib/news/format-client';

export interface SourceRow {
  id: string;
  nameFa: string;
  nameEn: string;
  domain: string;
  language: 'fa' | 'en';
  category: 'energy' | 'economy' | 'general';
  logo: string;
  enabled: boolean;
}

interface SourceFilterProps {
  sources: SourceRow[];
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

export function SourceFilter({ sources, selected, onChange, disabled }: SourceFilterProps) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(
    () => [
      { id: 'all', label: 'تمامی رسانه‌ها', icon: Layers, ids: sources.filter((s) => s.enabled).map((s) => s.id) },
      { id: 'fa', label: 'فقط رسانه‌های ایرانی', icon: MapPin, ids: sources.filter((s) => s.enabled && s.language === 'fa').map((s) => s.id) },
      { id: 'en', label: 'فقط رسانه‌های خارجی', icon: Globe2, ids: sources.filter((s) => s.enabled && s.language === 'en').map((s) => s.id) },
      { id: 'energy', label: 'رسانه‌های انرژی', icon: TrendingUp, ids: sources.filter((s) => s.enabled && s.category === 'energy').map((s) => s.id) },
      { id: 'economy', label: 'رسانه‌های اقتصادی', icon: TrendingUp, ids: sources.filter((s) => s.enabled && s.category === 'economy').map((s) => s.id) },
    ],
    [sources],
  );

  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    onChange(next);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Filter className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
      {groups.map((g) => {
        const Icon = g.icon;
        const active = selected.length === g.ids.length && g.ids.length > 0 && selected.every((s) => g.ids.includes(s));
        return (
          <Button
            key={g.id}
            variant={active ? 'default' : 'outline'}
            size="sm"
            className="h-7 gap-1.5 px-2.5 text-[12px]"
            onClick={() => onChange(g.ids)}
            disabled={disabled}
          >
            <Icon className="h-3 w-3" /> {g.label}
          </Button>
        );
      })}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant={selected.length > 0 && selected.length < sources.filter((s) => s.enabled).length ? 'secondary' : 'outline'} size="sm" className="h-7 gap-1.5 px-2.5 text-[12px]" disabled={disabled}>
            انتخاب دستی
            <Badge variant="outline" className="h-4 px-1 text-[10px] leading-4">{faNum(selected.length)}</Badge>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-0" dir="rtl">
          <div className="border-b px-3 py-2 text-[13px] font-semibold">انتخاب دستی رسانه‌ها</div>
          <ScrollArea className="max-h-96 news-scroll">
            <div className="space-y-0.5 p-2">
              {sources.map((s) => (
                <label
                  key={s.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] hover:bg-accent ${s.enabled ? '' : 'opacity-40'}`}
                >
                  <Checkbox checked={selected.includes(s.id)} onCheckedChange={() => toggle(s.id)} disabled={!s.enabled} />
                  <span className="flex-1 leading-tight">
                    {s.nameFa}
                    <span className="block text-[10px] text-muted-foreground" dir="ltr">{s.domain}</span>
                  </span>
                  <Badge variant="outline" className="text-[9px]">{s.language === 'fa' ? 'فارسی' : 'بین‌المللی'}</Badge>
                </label>
              ))}
            </div>
          </ScrollArea>
        </PopoverContent>
      </Popover>
    </div>
  );
}
