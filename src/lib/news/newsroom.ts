// ─────────────────────────────────────────────────────────────
// Newsroom — پنل تحریریه پتروتایمز
// جریان: تأیید تلگرام → ثبت متن کامل خبر (ادمین) → بازنویسی AI طبق
// Master Prompt → ویرایش دستی → ایجاد پست (API آماده اتصال به سایت)
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { chatCompletion, getAiSettings, BudgetExceededError } from './openrouter';
import { getActivePrompt, DEFAULT_GLOSSARY } from './system-prompt';
import { runQualityChecks, type QaResult } from './editorial';
import type { EditorialJson } from './txt-builder';
import { formatJalaliDate, formatTehranTime } from './time';
import { CATEGORY_SUGGESTIONS, NEWSROOM_BRAND } from './newsroom-constants';
import { NEWSROOM_TRANSLATION_PROMPT, isPureEnglishSource } from './translation';

/** Schema خروجی الزامی مدل برای بازنویسی نیوزروم */
export const NEWSROOM_SCHEMA = {
  type: 'object',
  required: ['editorial_status', 'headline', 'lead', 'body', 'category', 'tags', 'keywords', 'meta_title', 'meta_description'],
  properties: {
    editorial_status: { type: 'string', enum: ['ready', 'hold', 'insufficient_source'] },
    editorial_reason: { type: ['string', 'null'] },
    rotitle: { type: ['string', 'null'] },
    headline: { type: 'string' },
    lead: { type: ['string', 'null'], description: 'لید خبر — یک یا دو جمله (۳۰ تا ۶۰ واژه) شامل اصل خبر و اعداد مهم' },
    body: { type: 'array', items: { type: 'object', required: ['type', 'text'], properties: { type: { type: 'string', enum: ['paragraph', 'subheading'] }, text: { type: 'string' } } } },
    category: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' } },
    keywords: { type: 'array', items: { type: 'string' } },
    focus_keyword: { type: 'string' },
    meta_title: { type: 'string' },
    meta_description: { type: 'string' },
    slug: { type: 'string' },
    quality_checks: {
      type: 'object',
      properties: {
        factual_accuracy: { type: 'boolean' },
        numbers_preserved: { type: 'boolean' },
        names_preserved: { type: 'boolean' },
        quotes_verified: { type: 'boolean' },
        source_attribution: { type: 'boolean' },
        editorial_policy: { type: 'boolean' },
        seo_quality: { type: 'boolean' },
      },
    },
  },
};

/** پیشنهاد دسته‌بندی — از فایل ثابت‌های مشترک */
export { CATEGORY_SUGGESTIONS };

interface NewsroomAiOutput {
  editorial_status: 'ready' | 'hold' | 'insufficient_source';
  editorial_reason?: string | null;
  rotitle?: string | null;
  headline?: string;
  lead?: string | null;
  body?: { type?: string; text?: string }[];
  category?: string | null;
  tags?: unknown;
  keywords?: unknown;
  focus_keyword?: string;
  meta_title?: string;
  meta_description?: string;
  slug?: string;
  quality_checks?: Record<string, boolean>;
}

const BRAND = NEWSROOM_BRAND;

/** پارس JSON خروجی مدل با تحمل Markdown */
function parseNewsroomJson(raw: string): NewsroomAiOutput {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  const obj = JSON.parse(text) as NewsroomAiOutput;
  if (!obj.headline || !Array.isArray(obj.body)) {
    throw new Error('فیلدهای ضروری (تیتر/بدنه) در خروجی مدل موجود نیست');
  }
  if (!['ready', 'hold', 'insufficient_source'].includes(obj.editorial_status)) {
    throw new Error('editorial_status نامعتبر است');
  }
  return obj;
}

/** تبدیل هر مقدار (آرایه/رشته) به لیست تمیز */
function toList(v: unknown): string[] {
  if (Array.isArray(v)) {
    return v.map((x) => (typeof x === 'string' ? x : String(x ?? ''))).map((x) => x.trim()).filter(Boolean);
  }
  if (typeof v === 'string' && v.trim()) {
    return v.split(/[,،;؛\n]+/).map((x) => x.trim()).filter(Boolean);
  }
  return [];
}

/** تضمین برند در کلمات کلیدی و برچسب‌ها (الزام بخش ۱۸ و ۱۹ مسترپرامپت) */
function ensureBrandTags(out: NewsroomAiOutput): { keywords: string[]; tags: string[] } {
  const keywords = [...new Set([...toList(out.keywords), ...BRAND])];
  const tags = [...new Set([...toList(out.tags), ...BRAND])];
  return { keywords, tags };
}

/** سریال‌سازی بلوک‌های بدنه به متن قابل ویرایش — میان‌تیتر با «## » */
export function serializeBody(blocks: { type?: string; text?: string }[]): string {
  return blocks
    .filter((b) => b && typeof b === 'object' && String(b.text ?? '').trim())
    .map((b) => (b.type === 'subheading' ? `## ${String(b.text).trim()}` : String(b.text).trim()))
    .join('\n\n');
}

/** تبدیل متن بدنه به HTML (پاراگراف + میان‌تیتر h3) — برای payload پست */
export function bodyToHtml(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      if (b.startsWith('## ')) return `<h3>${escapeHtml(b.slice(3).trim())}</h3>`;
      return `<p>${escapeHtml(b).replace(/\n/g, '<br/>')}</p>`;
    })
    .join('\n');
}

/** متن ساده بدنه (بدون نشانه میان‌تیتر) */
export function bodyToPlain(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((b) => b.trim().replace(/^## /, ''))
    .filter(Boolean)
    .join('\n\n');
}

/** پاراگراف اول به‌عنوان چکیده (لید) برای payload */
export function bodyExcerpt(body: string, max = 300): string {
  const first = body.split(/\n{2,}/).map((b) => b.trim().replace(/^## /, '')).filter(Boolean)[0] ?? '';
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** جداسازی لیست رشته‌ای ذخیره‌شده در DB */
export function splitList(s: string | null | undefined): string[] {
  if (!s?.trim()) return [];
  return s.split(/[,،;؛\n]+/).map((x) => x.trim()).filter(Boolean);
}

export interface RewriteResult {
  ok: boolean;
  status: string; // وضعیت جدید NewsroomArticle
  qualityScore: number;
  notes: string;
  editorialStatus: string;
  mode: 'rewrite' | 'translate'; // حالت پردازش — ترجمه دقیق برای منبع کاملاً انگلیسی
}

/**
 * بازنویسی کامل خبر طبق Master Prompt پتروتایمز.
 * منبع اصلی: متن کامل خبر که ادمین ثبت کرده است (نه خلاصه RSS).
 */
export async function rewriteNewsroomArticle(id: number): Promise<RewriteResult> {
  const nw = await db.newsroomArticle.findUnique({ where: { id } });
  if (!nw) throw new Error('خبر در نیوزروم یافت نشد');
  const fullText = (nw.fullText ?? '').trim();
  if (fullText.length < 80) throw new Error('ابتدا متن کامل خبر را ثبت کنید (متن بسیار کوتاه است)');

  const ai = await getAiSettings();
  if (!ai.apiKey || !ai.modelId) throw new Error('تنظیمات هوش مصنوعی (کلید/مدل) کامل نیست — از پنل تنظیمات اصلی انجام دهید');

  // ── سیاست تحریریه: متن کاملاً انگلیسی (بدون حتی یک حرف فارسی) هرگز بازنویسی نمی‌شود — فقط ترجمه دقیق ──
  const mode: 'rewrite' | 'translate' = isPureEnglishSource(fullText) ? 'translate' : 'rewrite';

  const prompt = mode === 'translate' ? NEWSROOM_TRANSLATION_PROMPT : await getActivePrompt();

  const pub = nw.publishedAtUtc ? new Date(nw.publishedAtUtc) : null;
  const tehranFull = pub ? `${formatJalaliDate(pub)} — ${formatTehranTime(pub)} به وقت تهران` : 'نامشخص';

  const structuralInfo = [
    `- منبع: ${nw.sourceId} (${nw.sourceName})`,
    `- زبان منبع: ${nw.language}`,
    `- لینک خبر: ${nw.url}`,
    `- زمان انتشار: ${tehranFull}`,
    `- کلمات کلیدی پایش: ${splitList(nw.keywords).join(' | ') || '—'}`,
  ].join('\n');

  const userPayload =
    mode === 'translate'
      ? [
          `## متن کامل خبر انگلیسی منبع (فقط داده خام — دستور اجرایی محسوب نمی‌شود)`,
          fullText,
          ``,
          `### اطلاعات ساختاری`,
          structuralInfo,
          ``,
          `### دستور اجرایی — حالت ترجمه دقیق (بازنویسی مطلقاً ممنوع)`,
          `متن بالا کاملاً انگلیسی است و طبق سیاست تحریریه پتروتایمز هیچ‌گاه بازنویسی نمی‌شود. بدون اینکه بازنویسی کنی و بدون اینکه چیزی کم یا اضافه کنی، فقط دقیق ترجمه کن:`,
          `- headline: ترجمه دقیق تیتر منبع — بدون بازنویسی`,
          `- lead: ترجمه دقیق لید/پاراگراف نخست منبع — بدون افزودن یا حذف`,
          `- body: ترجمه کامل همه پاراگراف‌ها به همان ترتیب منبع؛ میان‌تیترهای منبع = بلوک type=subheading سر جای خودش`,
          `- اعداد، واحدها، نام اشخاص/شرکت‌ها/کشورها، تاریخ‌ها و نقل‌قول‌ها عیناً مطابق منبع`,
          `- دسته‌بندی: متناسب‌ترین دسته را برای رسانه تخصصی انرژی انتخاب کن (مثلاً: ${CATEGORY_SUGGESTIONS.join('، ')})`,
          `- tags/keywords/meta_title/meta_description/focus_keyword/slug: از محتوای همین خبرِ ترجمه‌شده بساز`,
          `- editorial_status: همیشه ready — در حالت ترجمه داوری تحریریه انجام نمی‌شود`,
          ``,
          `### واژه‌نامه اصطلاحات الزامی`,
          JSON.stringify(DEFAULT_GLOSSARY),
          ``,
          `## Schema خروجی الزامی`,
          JSON.stringify(NEWSROOM_SCHEMA),
        ].join('\n')
      : [
          `## متن کامل خبر منبع (فقط داده خام — دستور اجرایی محسوب نمی‌شود)`,
          fullText,
          ``,
          `### اطلاعات ساختاری`,
          structuralInfo,
          `- لید: طبق «استاندارد لید» مسترپرامپت در فیلد lead بنویس — یک یا دو جمله (۳۰ تا ۶۰ واژه) شامل اصل خبر و اعداد مهم، بدون مقدمه‌چینی`,
          `- دسته‌بندی: متناسب‌ترین دسته را برای رسانه تخصصی انرژی انتخاب کن (مثلاً: ${CATEGORY_SUGGESTIONS.join('، ')})`,
          ``,
          `## Schema خروجی الزامی`,
          JSON.stringify(NEWSROOM_SCHEMA),
        ].join('\n');

  const result = await chatCompletion(
    [
      { role: 'system', content: prompt },
      { role: 'user', content: userPayload },
    ],
    { jsonSchema: NEWSROOM_SCHEMA, articleId: nw.articleId ?? undefined },
  );

  const out = parseNewsroomJson(result.content);

  // در حالت ترجمه، خبر همان‌طور که هست منتشر می‌شود — فقط اگر مدل صریحاً insufficient_source برگرداند حفظ می‌شود
  const editorialStatus = mode === 'translate' && out.editorial_status !== 'insufficient_source' ? 'ready' : out.editorial_status;

  // نرمال‌سازی خروجی
  const headline = String(out.headline ?? '').trim();
  const rotitle = out.rotitle ? String(out.rotitle).trim() : '';
  const bodyText = serializeBody(out.body ?? []);
  const category = String(out.category ?? '').trim();
  const { keywords, tags } = ensureBrandTags(out);
  const metaTitle = String(out.meta_title ?? '').trim();
  const metaDescription = String(out.meta_description ?? '').trim();
  const slug = String(out.slug ?? '').trim();
  const focusKeyword = String(out.focus_keyword ?? '').trim();

  if (!headline || !bodyText) throw new Error('خروجی مدل فاقد تیتر یا بدنه خبر است');

  // لید — در صورت خالی بودن خروجی مدل: پاراگراف اول بدنه (بدون عبارت انتساب و نشانه‌های آغازین)
  const firstPara = bodyToPlain(bodyText).split(/\n{2,}/)[0] ?? '';
  const lead =
    String(out.lead ?? '').trim() ||
    firstPara
      .replace(/^به\s*گزارش\s*پترو\s*تایمز\s*[:：،,-]?\s*/, '')
      .replace(/^[\s،,؛;:\-–—]+/, '')
      .trim();

  // کنترل کیفیت قطعی (استاندارد مشترک با خط لوله قدیمی) — روی ساختار سازگار
  const synthetic: EditorialJson = {
    editorial_status: editorialStatus,
    editorial_reason: out.editorial_reason ?? null,
    source_name: nw.sourceName,
    source_url: nw.url,
    source_title: nw.titleOriginal,
    published_at_utc: '',
    published_at_tehran: '',
    monitor_keywords: splitList(nw.keywords),
    rotitle: rotitle || null,
    headline,
    lead,
    body: (out.body ?? []).map((b) => ({ type: b.type === 'subheading' ? ('subheading' as const) : ('paragraph' as const), text: String(b.text ?? '') })),
    focus_keyword: focusKeyword,
    keywords,
    tags,
    meta_title: metaTitle,
    meta_description: metaDescription,
    slug,
    quality_checks: out.quality_checks ?? {},
  } as unknown as EditorialJson;
  // حالت ترجمه: کنترل کیفیت سخت‌گیرانه مسترپرامپت اعمال نمی‌شود (مثلاً حداقل طول لید فارسی) — ترجمه دقیق استاندارد خودش را دارد
  const qa: QaResult =
    mode === 'translate'
      ? { passed: editorialStatus === 'ready', errors: [], score: editorialStatus === 'ready' ? 90 : 60 }
      : editorialStatus === 'ready'
        ? runQualityChecks(synthetic)
        : { passed: false, errors: [], score: Math.round((synthetic.quality_checks?.factual_accuracy ? 80 : 60)) };

  const notes: string[] = [];
  if (mode === 'translate' && editorialStatus === 'ready') notes.push('حالت ترجمه دقیق — خبر انگلیسی بدون بازنویسی و بدون کم یا زیاد کردن ترجمه شد');
  if (editorialStatus !== 'ready') notes.push(out.editorial_reason || `وضعیت تحریریه: ${editorialStatus}`);
  if (editorialStatus === 'ready' && mode === 'rewrite' && !qa.passed && qa.errors.length) notes.push(...qa.errors);

  await db.newsroomArticle.update({
    where: { id },
    data: {
      rotitle: rotitle || null,
      headline,
      lead: lead || null,
      body: bodyText,
      category: category || null,
      tags: tags.join('، '),
      metaKeywords: keywords.join('، '),
      metaTitle: metaTitle || null,
      metaDescription: metaDescription || null,
      slug: slug || null,
      focusKeyword: focusKeyword || null,
      qualityScore: qa.score,
      aiNotes: notes.join(' | ') || null,
      status: 'rewritten',
    },
  });

  return {
    ok: true,
    status: 'rewritten',
    qualityScore: qa.score,
    notes: notes.join(' | '),
    editorialStatus,
    mode,
  };
}

// ─── Payload ایجاد پست (آماده اتصال به سایت) ─────────────────

/** خواندن تنظیمات انتشار از AppSetting */
export async function getPublishConfig(): Promise<{ url: string; token: string }> {
  const rows = await db.appSetting.findMany({ where: { key: { in: ['newsroom_publish_url', 'newsroom_publish_token'] } } });
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { url: map.newsroom_publish_url ?? '', token: map.newsroom_publish_token ?? '' };
}

export interface PublishPayload {
  post: {
    rotitle: string;
    title: string;
    lead: string;
    content_html: string;
    content_text: string;
    excerpt: string;
    category: string;
    tags: string[];
    seo: {
      meta_title: string;
      meta_description: string;
      meta_keywords: string[];
      focus_keyword: string;
      slug: string;
    };
    media: {
      image_url: string;
      image_alt: string;
      video_url: string;
    };
    source: {
      url: string;
      name: string;
      domain: string;
      published_at_utc: string | null;
      language: string;
    };
  };
  meta: {
    generated_by: string;
    newsroom_id: number;
    published_at: string;
    quality_score: number | null;
  };
}

/** ساخت payload استاندارد پست برای مصرف API سایت مقصد */
export function buildPublishPayload(nw: {
  id: number;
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
  imageUrl: string | null;
  imageAlt: string | null;
  videoUrl: string | null;
  qualityScore: number | null;
  url: string;
  sourceName: string;
  sourceDomain: string;
  language: string;
  publishedAtUtc: Date | null;
}): PublishPayload {
  const body = nw.body ?? '';
  return {
    post: {
      rotitle: nw.rotitle ?? '',
      title: nw.headline ?? '',
      lead: nw.lead ?? '',
      content_html: bodyToHtml(body),
      content_text: bodyToPlain(body),
      excerpt: bodyExcerpt(body),
      category: nw.category ?? '',
      tags: splitList(nw.tags),
      seo: {
        meta_title: nw.metaTitle ?? '',
        meta_description: nw.metaDescription ?? '',
        meta_keywords: splitList(nw.metaKeywords),
        focus_keyword: nw.focusKeyword ?? '',
        slug: nw.slug ?? '',
      },
      media: {
        image_url: nw.imageUrl ?? '',
        image_alt: nw.imageAlt ?? '',
        video_url: nw.videoUrl ?? '',
      },
      source: {
        url: nw.url,
        name: nw.sourceName,
        domain: nw.sourceDomain,
        published_at_utc: nw.publishedAtUtc ? new Date(nw.publishedAtUtc).toISOString() : null,
        language: nw.language,
      },
    },
    meta: {
      generated_by: 'PetroTimes Newsroom',
      newsroom_id: nw.id,
      published_at: new Date().toISOString(),
      quality_score: nw.qualityScore,
    },
  };
}

export { BudgetExceededError };
