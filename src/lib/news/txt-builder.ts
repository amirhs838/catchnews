// ─────────────────────────────────────────────────────────────
// تولید فایل TXT استاندارد پتروتایمز (UTF-8، بدون Markdown/HTML)
// ساختار دقیق مطابق استاندارد تحریریه
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';

export interface EditorialJson {
  editorial_status: 'ready' | 'hold' | 'insufficient_source';
  editorial_reason: string | null;
  source_name: string;
  source_url: string;
  source_title: string;
  published_at_utc: string;
  published_at_tehran: string;
  monitor_keywords: string[];
  rotitle: string | null;
  headline: string;
  lead: string;
  body: { type: 'paragraph' | 'subheading'; text: string }[];
  focus_keyword: string;
  keywords: string[];
  tags: string[];
  meta_title: string;
  meta_description: string;
  slug: string;
  quality_checks: {
    factual_accuracy: boolean;
    numbers_preserved: boolean;
    names_preserved: boolean;
    quotes_verified: boolean;
    source_attribution: boolean;
    editorial_policy: boolean;
    seo_quality: boolean;
  };
}

const LINE = '==================================================';
const DIV = '--------------------------------------------------';

/** ساخت متن کامل فایل TXT */
export function buildTxtFile(ai: EditorialJson, matchedKeywords: string[]): string {
  const hasRo = !!ai.rotitle && ai.rotitle.trim().length > 0;
  const out: string[] = [];

  out.push(LINE);
  out.push('پترو تایمز | PetroTimes');
  out.push(LINE);
  out.push('');

  if (hasRo) {
    out.push('روتیتر:');
    out.push('');
    out.push(ai.rotitle!.trim());
    out.push('');
  }

  out.push('تیتر:');
  out.push('');
  out.push(ai.headline.trim());
  out.push('');
  out.push('لید:');
  out.push('');
  out.push(ai.lead.trim());
  out.push('');
  out.push(DIV);
  out.push('');
  out.push('بدنه خبر:');
  out.push('');
  for (const block of ai.body) {
    if (block.type === 'subheading') {
      out.push(block.text.trim());
      out.push('');
    } else {
      out.push(block.text.trim());
      out.push('');
    }
  }
  out.push(DIV);
  out.push('');
  out.push('کلمه کلیدی اصلی:');
  out.push('');
  out.push(ai.focus_keyword.trim());
  out.push('');
  out.push('کلمات کلیدی:');
  out.push('');
  out.push([...new Set([...ai.keywords.map((k) => k.trim()), 'پترو تایمز', 'PetroTimes'])].join(', '));
  out.push('');
  out.push('برچسب‌ها:');
  out.push('');
  out.push([...new Set([...ai.tags.map((t) => t.trim()), 'پترو تایمز', 'PetroTimes'])].join(', '));
  out.push('');
  out.push('متا تایتل:');
  out.push('');
  out.push(ai.meta_title.trim());
  out.push('');
  out.push('متا دیسکریپشن:');
  out.push('');
  out.push(ai.meta_description.trim());
  out.push('');
  out.push('نامک پیشنهادی:');
  out.push('');
  out.push(ai.slug.trim());
  out.push('');
  out.push(DIV);
  out.push('');
  out.push('اطلاعات منبع — مخصوص تحریریه');
  out.push('');
  out.push('نام رسانه منبع:');
  out.push('');
  out.push(ai.source_name || '—');
  out.push('');
  out.push('تیتر اصلی منبع:');
  out.push('');
  out.push(ai.source_title || '—');
  out.push('');
  out.push('کلمه کلیدی پایش:');
  out.push('');
  out.push(matchedKeywords.join(' | ') || '—');
  out.push('');
  out.push('تاریخ انتشار منبع:');
  out.push('');
  out.push(ai.published_at_tehran || '—');
  out.push('');
  out.push('ساعت انتشار منبع به وقت تهران:');
  out.push('');
  out.push(ai.published_at_tehran?.match(/\d{2}:\d{2}/)?.[0] ?? '—');
  out.push('');
  out.push('لینک منبع:');
  out.push('');
  out.push(ai.source_url || '—');
  out.push('');
  out.push(LINE);
  return out.join('\n');
}

/** نام استاندارد فایل: PetroTimes_[Source]_[TehranDate]_[Time]_[ArticleID].txt */
export async function buildFileName(articleId: number, sourceName: string, publishedAtUtc: string | null): Promise<string> {
  const pub = publishedAtUtc ? new Date(publishedAtUtc) : new Date();
  // تاریخ و ساعت تهران با ارقام لاتین (سازگار با نام فایل)
  const g = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(pub);
  const part = (t: string) => g.find((p) => p.type === t)?.value ?? '00';
  const dateStr = `${part('year')}-${part('month')}-${part('day')}`;
  const timeStr = `${part('hour')}${part('minute')}`;
  const source = sourceName.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 24) || 'News';
  const artStr = String(articleId).padStart(5, '0');
  return `PetroTimes_${source}_${dateStr}_${timeStr}_${artStr}.txt`;
}
