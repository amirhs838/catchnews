// ─────────────────────────────────────────────────────────────
// موتور تطبیق موضوعی — برچسب‌گذاری ۳۲ موضوع پتروتایمز با شاهد تیتر/لید
//
// اصول (هم‌راستا با موتور کالایی product-match):
// - هر عبارت چندکلمه‌ای یک واحد کامل است و با مرز واژه و فاصله منعطف تطبیق می‌خورد
// - نرمال‌سازی مشترک: ی/ي، ک/ك، ارقام، نیم‌فاصله → فاصله؛ + و % و کامای نام‌گذاری سالم
// - مخفف‌ها (LNG/WTI/OPEC+/IRENEX/NPC) حساس به حروف بزرگ با مرز لاتین سخت
// - شاهد زمینه الزامی (موضوعی یا فرم‌محور) — «نرخ خوراک» بدون قرینه نفت/گاز/پتروشیمی رد می‌شود
// - نگهبان موضوعی: شاهد ضعیف + واژه نگهبان (ذخایر اثبات‌شده، خبر داخلی قیمت و...) → رد
// - blockedInside: شاهد اوپک داخل OPEC+ برچسب اوپک نمی‌گیرد
// - خروجی: برچسب‌ها با شواهد قابل مشاهده + دلایل رد برای شفافیت تحریریه
// ─────────────────────────────────────────────────────────────

import { normalizeCommodityText } from './product-match';
import type { Topic, TopicFamily, TopicPhrase } from './topic-glossary';

export interface TopicMatch {
  topicKey: string;
  label: string; // برچسب سردبیر (نام فارسی موضوع)
  familyKey: string;
  familyTitle: string;
  lang: 'fa' | 'en';
  phrase: string; // عبارت واقعی تطبیق‌خورده از تیتر/لید
  form: string; // فرم واژه‌نامه که تطبیق کرد
  field: 'title' | 'lead' | 'titleAlt';
  weak: boolean;
}

export interface TopicMatchResult {
  matches: TopicMatch[];
  rejected: string[]; // دلایل رد برچسب‌ها (شفافیت تحریریه)
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CompiledPhrase {
  re: RegExp;
  form: string;
  weak: boolean;
  ctxTerms?: string[];
}

const compiledCache = new Map<string, CompiledPhrase>();

function compileForm(form: TopicPhrase): CompiledPhrase {
  const cacheKey = `t|${form.p}|${form.acronym ? 1 : 0}`;
  const cached = compiledCache.get(cacheKey);
  if (cached) return cached;
  const out: CompiledPhrase = { form: form.p, weak: !!form.weak, ctxTerms: form.ctxTerms, re: null as unknown as RegExp };
  if (form.acronym) {
    const tokens = form.p.trim().split(/\s+/).map(escapeRegex);
    const body = tokens.join('[\\s]*');
    out.re = new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])`, 'g');
  } else {
    const norm = normalizeCommodityText(form.p);
    const tokens = norm.split(' ').filter(Boolean).map(escapeRegex);
    const body = tokens.join('[\\s]*');
    out.form = norm;
    out.re = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'gu');
  }
  compiledCache.set(cacheKey, out);
  return out;
}

interface RawEvidence {
  topicKey: string;
  lang: 'fa' | 'en';
  phrase: string;
  form: string;
  field: 'title' | 'lead' | 'titleAlt';
  start: number;
  end: number;
  weak: boolean;
  ctxTerms?: string[];
}

function hasContext(text: string, terms: string[] | undefined): boolean {
  if (!terms || terms.length === 0) return true;
  return terms.some((t) => text.includes(normalizeCommodityText(t)));
}

/** تطبیق یک خانواده موضوعی با تیتر اصلی، تیتر ترجمه و لید */
export function matchTopics(input: { title: string; lead?: string | null; titleAlt?: string | null }, family: TopicFamily): TopicMatchResult {
  const rejected: string[] = [];
  const titleNorm = normalizeCommodityText(input.title || '');
  const leadNorm = normalizeCommodityText(input.lead || '');
  const altNorm = normalizeCommodityText(input.titleAlt || '');
  const titleCase = input.title || '';
  const leadCase = input.lead || '';
  const altCase = input.titleAlt || '';
  const combinedNorm = [titleNorm, leadNorm, altNorm].filter(Boolean).join(' ').trim();
  if (!combinedNorm) return { matches: [], rejected: ['متن تیتر و لید خالی است'] };

  const evidence: RawEvidence[] = [];

  const runRegex = (re: RegExp, text: string, field: 'title' | 'lead' | 'titleAlt', lang: 'fa' | 'en', topic: Topic, meta: { form: string; weak: boolean; ctxTerms?: string[]; acronym: boolean }) => {
    if (!text) return;
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = re.exec(text)) !== null && guard < 25) {
      guard++;
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      evidence.push({
        topicKey: topic.key,
        lang,
        phrase: m[0],
        form: meta.form,
        field,
        start: m.index,
        end: m.index + m[0].length,
        weak: meta.weak,
        ctxTerms: meta.ctxTerms,
      });
    }
  };

  for (const topic of family.topics) {
    for (const f of topic.faForms) {
      const c = compileForm(f);
      if (f.acronym) {
        runRegex(c.re, titleCase, 'title', 'fa', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: true });
        runRegex(c.re, leadCase, 'lead', 'fa', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: true });
      } else {
        runRegex(c.re, titleNorm, 'title', 'fa', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: false });
        runRegex(c.re, leadNorm, 'lead', 'fa', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: false });
        runRegex(c.re, altNorm, 'titleAlt', 'fa', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: false });
      }
    }
    for (const f of topic.enForms) {
      const c = compileForm(f);
      if (f.acronym) {
        runRegex(c.re, titleCase, 'title', 'en', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: true });
        runRegex(c.re, leadCase, 'lead', 'en', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: true });
      } else {
        runRegex(c.re, titleNorm, 'title', 'en', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: false });
        runRegex(c.re, leadNorm, 'lead', 'en', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: false });
        runRegex(c.re, altNorm, 'titleAlt', 'en', topic, { form: c.form, weak: c.weak, ctxTerms: c.ctxTerms, acronym: false });
      }
    }
  }

  if (evidence.length === 0) return { matches: [], rejected };

  // ── نگهبان ۱: شاهد زمینه الزامی (موضوعی یا فرم‌محور) ──
  for (let i = evidence.length - 1; i >= 0; i--) {
    const ev = evidence[i];
    const topic = family.topics.find((t) => t.key === ev.topicKey);
    const terms = topic?.contextTerms ?? ev.ctxTerms;
    if (!hasContext(combinedNorm, terms)) {
      rejected.push(`برچسب «${topic?.fa ?? ev.topicKey}» بدون شاهد زمینه لازم رد شد (عبارت: ${ev.phrase})`);
      evidence.splice(i, 1);
    }
  }
  if (evidence.length === 0) return { matches: [], rejected };

  // ── نگهبان ۲: blockedInside — شاهد داخل شاهد موضوع دیگر (اوپک داخل OPEC+) ──
  for (let i = evidence.length - 1; i >= 0; i--) {
    const ev = evidence[i];
    const topic = family.topics.find((t) => t.key === ev.topicKey);
    const blockedBy = topic?.blockedInside;
    if (!blockedBy) continue;
    const inside = evidence.some((o) => o.topicKey === blockedBy && o.start <= ev.start && ev.end <= o.end);
    if (inside) {
      rejected.push(`برچسب «${topic?.fa}» داخل شاهد موضوعی مشخص‌تر ثبت نشد (${ev.phrase})`);
      evidence.splice(i, 1);
    }
  }
  if (evidence.length === 0) return { matches: [], rejected };

  // ── نگهبان ۳: شاهد ضعیف + نگهبان موضوعی ──
  const byTopic = new Map<string, RawEvidence[]>();
  for (const ev of evidence) {
    const arr = byTopic.get(ev.topicKey) ?? [];
    arr.push(ev);
    byTopic.set(ev.topicKey, arr);
  }
  for (const [key, arr] of byTopic) {
    const topic = family.topics.find((t) => t.key === key);
    const guard = topic?.negativeGuardTerms;
    if (guard && guard.length > 0 && arr.every((e) => e.weak)) {
      const guardHit = guard.some((g) => combinedNorm.includes(normalizeCommodityText(g)));
      if (guardHit) {
        for (const ev of arr) {
          const idx = evidence.indexOf(ev);
          if (idx >= 0) evidence.splice(idx, 1);
        }
        rejected.push(`برچسب «${topic?.fa}» فقط با شاهد ضعیف (${arr.map((e) => e.phrase).join('، ')}) و واژه نگهبان موضوعی رد شد`);
      }
    }
  }
  if (evidence.length === 0) return { matches: [], rejected };

  // ── نگهبان ۴: همپوشانی درون‌موضوعی — طولانی‌ترین شاهد هر موضوع ──
  const kept: RawEvidence[] = [];
  for (const [, arr] of byTopic) {
    const alive = arr.filter((e) => evidence.includes(e));
    alive.sort((a, b) => b.end - b.start - (a.end - a.start));
    const chosen: RawEvidence[] = [];
    for (const ev of alive) {
      if (!chosen.some((c) => ev.start < c.end && c.start < ev.end)) chosen.push(ev);
    }
    chosen.sort((a, b) => (a.field === 'title' ? -1 : 1) - (b.field === 'title' ? -1 : 1) || a.start - b.start);
    kept.push(...chosen.slice(0, 4));
  }
  if (kept.length === 0) return { matches: [], rejected };

  const matches: TopicMatch[] = kept.map((ev) => {
    const topic = family.topics.find((t) => t.key === ev.topicKey);
    return {
      topicKey: ev.topicKey,
      label: topic?.fa ?? ev.topicKey,
      familyKey: family.key,
      familyTitle: family.title,
      lang: ev.lang,
      phrase: ev.phrase,
      form: ev.form,
      field: ev.field,
      weak: ev.weak,
    };
  });
  return { matches, rejected };
}
