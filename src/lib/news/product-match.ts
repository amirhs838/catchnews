// ─────────────────────────────────────────────────────────────
// موتور تطبیق واژه‌نامه کالایی — برچسب‌گذاری محصول/گرید با شواهد
//
// اصول:
// - هر عبارت چندکلمه‌ای با مرز واژه و فاصله منعطف تطبیق می‌خورد
//   (پلی‌اتیلن / پلی اتیلن / پلی-اتیلن یکی‌اند؛ «10ppm» و «10 ppm» یکی‌اند)
// - نرمال‌سازی: ی/ي، ک/ك، ارقام فارسی/عربی/لاتین، اعراب، فاصله/نیم‌فاصله
//   * عدد اعشاری، درصد، کامای نام‌گذاری شیمیایی (1,3) و علامت + تخریب نمی‌شوند
//   * نرمال‌سازی فقط روی نسخه پردازشی انجام می‌شود؛ تیتر اصلی دست‌نخورده می‌ماند
// - مخفف‌های چندمعنی (PET/PP/LAB/EPS/DAP/MEA/DEA/TEA/...) حساس به حروف
//   بزرگ + شاهد زمینه شیمیایی تطبیق می‌خورند («tea exports» تری‌اتانول‌آمین نیست)
// - نام‌های مرکب (ABS/SBR/MEG و...) اجزای داخل نام را برچسب نمی‌زنند
// - اصطلاح چترِ خانواده (پلی‌اتیلن، سنگ آهن و...) داخل تطبیق یک گرید
//   مشخص برچسب جدا نمی‌گیرد
// - خروجی: شواهد قابل مشاهده (عبارت واقعی تطبیق‌خورده + تیتر/لید)
// ─────────────────────────────────────────────────────────────

import {
  CHEMICAL_CONTEXT_TERMS,
  type GlossaryFamily,
  type GlossaryPhrase,
  type GlossarySubject,
} from './commodity-glossary';

export interface ProductMatch {
  subjectKey: string;
  label: string; // نام نمایشی فارسی برای سردبیر
  kind: 'product' | 'grade' | 'family';
  familyKey: string;
  familyTitle: string;
  lang: 'fa' | 'en';
  phrase: string; // عبارت واقعی تطبیق‌خورده از تیتر/لید
  form: string; // فرم واژه‌نامه که تطبیق کرد
  field: 'title' | 'lead';
  weak: boolean; // تطبیق ضعیف — نیازمند بررسی موضوع سردبیر
  note?: string;
}

export interface ProductMatchResult {
  matches: ProductMatch[];
  rejected: string[]; // دلایل رد برچسب‌ها (شفافیت برای تحریریه)
}

// ─── نرمال‌سازی نسخه پردازشی ────────────────────────────────

const AR_FA_MAP: Record<string, string> = { 'ي': 'ی', 'ﻻ': 'لا', 'أ': 'ا', 'إ': 'ا', 'ٱ': 'ا', 'ﻚ': 'ک', 'ك': 'ک', 'ة': 'ه', 'ؤ': 'و' };
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** نرمال‌سازی برای تطبیق کالایی — حروف/ارقام یکسان، جداکننده‌ها منعطف، اعداد و + و % سالم */
export function normalizeCommodityText(text: string): string {
  if (!text) return '';
  let t = text.normalize('NFC');
  t = t.replace(/[يﻻأإٱﻚكةؤ]/g, (c) => AR_FA_MAP[c] ?? c);
  t = t.replace(/[\u064B-\u065F\u0670\u0640]/g, ''); // اعراب + کشیده
  t = t.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)));
  t = t.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  t = t.replace(/\u066B/g, '.').replace(/\u066C/g, ','); // ممیز/هزارگان فارسی
  t = t.replace(/٪/g, '%');
  t = t.replace(/[\u200B-\u200F]/g, ' '); // نیم‌فاصله و کنترل‌ها → فاصله
  // نقطه/کاما فقط بین ارقام حفظ می‌شود (عدد اعشاری، کامای نام‌گذاری شیمیایی)
  t = t.replace(/(\d)\.(?=\d)/g, '$1\u0001');
  t = t.replace(/(\d)[,،](?=\d)/g, '$1\u0002');
  // فقط حروف، رقم، فاصله، +، % و جداکننده‌های محافظت‌شده باقی می‌مانند
  t = t.replace(/[^\p{L}\p{N}\s+%_\u0001\u0002]/gu, ' ');
  t = t.replace(/\u0001/g, '.').replace(/\u0002/g, ',');
  t = t.replace(/\s+/g, ' ').trim().toLowerCase();
  return t;
}

/** نسخه حفظ‌کننده حروف بزرگ برای مخفف‌ها — فقط فاصله/حروف یکسان می‌شوند */
function casePreservingText(text: string): string {
  if (!text) return '';
  let t = text.normalize('NFC');
  t = t.replace(/[يﻻأإٱﻚكةؤ]/g, (c) => AR_FA_MAP[c] ?? c);
  t = t.replace(/[\u064B-\u065F\u0670\u0640]/g, '');
  t = t.replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)));
  t = t.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  t = t.replace(/[\u200B-\u200F]/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CompiledPhrase {
  re: RegExp;
  form: string;
  weak: boolean;
  composite: boolean;
  ctx: boolean;
  acronym: boolean;
}

const phraseCache = new Map<string, CompiledPhrase>();

function compileForm(form: GlossaryPhrase): CompiledPhrase {
  const cacheKey = `f|${form.p}|${form.acronym ? 1 : 0}`;
  const cached = phraseCache.get(cacheKey);
  if (cached) return cached;
  const norm = normalizeCommodityText(form.p);
  const tokens = norm.split(' ').filter(Boolean).map(escapeRegex);
  const body = tokens.join('[\\s]*');
  // مرز واژه: پیش/پس از عبارت نباید حرف یا رقم باشد
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'gu');
  const compiled: CompiledPhrase = { re, form: norm, weak: !!form.weak, composite: !!form.composite, ctx: !!form.ctx, acronym: !!form.acronym };
  phraseCache.set(cacheKey, compiled);
  return compiled;
}

const acronymCache = new Map<string, RegExp>();

/** مخفف لاتین — حساس به حروف بزرگ، مرز واژه سخت (فقط حروف/ارقام لاتین) */
function compileAcronym(form: GlossaryPhrase): RegExp {
  const cached = acronymCache.get(form.p);
  if (cached) return cached;
  const tokens = form.p.trim().split(/\s+/).map(escapeRegex);
  const body = tokens.join('[\\s]*');
  const re = new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])`, 'g');
  acronymCache.set(form.p, re);
  return re;
}

// ─── ساختارهای کمکی تطبیق ───────────────────────────────────

interface RawEvidence {
  subjectKey: string;
  kind: 'product' | 'grade' | 'family';
  lang: 'fa' | 'en';
  phrase: string;
  form: string;
  field: 'title' | 'lead';
  start: number;
  end: number;
  weak: boolean;
  composite: boolean;
  ctx: boolean;
  viaPattern?: string;
}

function descendantMap(family: GlossaryFamily): Map<string, string[]> {
  // برای هر موضوع، کلید همه نسل‌های فرزند
  const childrenOf = new Map<string, string[]>();
  for (const s of family.subjects) {
    if (s.parent) {
      const arr = childrenOf.get(s.parent) ?? [];
      arr.push(s.key);
      childrenOf.set(s.parent, arr);
    }
  }
  const allDescendants = new Map<string, string[]>();
  const collect = (key: string, acc: Set<string>) => {
    for (const c of childrenOf.get(key) ?? []) {
      if (!acc.has(c)) {
        acc.add(c);
        collect(c, acc);
      }
    }
  };
  for (const s of family.subjects) {
    const acc = new Set<string>();
    collect(s.key, acc);
    allDescendants.set(s.key, [...acc]);
  }
  return allDescendants;
}

function hasContext(text: string, terms: string[] | undefined): boolean {
  if (!terms || terms.length === 0) return true;
  return terms.some((t) => text.includes(normalizeCommodityText(t)));
}

/**
 * تطبیق یک خانواده واژه‌نامه با تیتر و لید.
 * خروجی: برچسب‌های مستند با شواهد + دلایل رد (برای شفافیت تحریریه)
 */
export function matchProductFamily(input: { title: string; lead?: string | null }, family: GlossaryFamily): ProductMatchResult {
  const rejected: string[] = [];
  const titleNorm = normalizeCommodityText(input.title || '');
  const leadNorm = normalizeCommodityText(input.lead || '');
  const titleCase = casePreservingText(input.title || '');
  const leadCase = casePreservingText(input.lead || '');
  const combinedNorm = `${titleNorm} ${leadNorm}`.trim();
  if (!combinedNorm) return { matches: [], rejected: ['متن تیتر و لید خالی است'] };

  const desc = descendantMap(family);
  const evidence: RawEvidence[] = [];

  const runRegex = (
    re: RegExp,
    text: string,
    field: 'title' | 'lead',
    lang: 'fa' | 'en',
    subject: GlossarySubject | null,
    meta: { weak: boolean; composite: boolean; ctx: boolean; form: string; viaPattern?: string },
  ) => {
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
        subjectKey: subject?.key ?? '__family__',
        kind: subject ? subject.kind : 'family',
        lang,
        phrase: m[0],
        form: meta.form,
        field,
        start: m.index,
        end: m.index + m[0].length,
        weak: meta.weak,
        composite: meta.composite,
        ctx: meta.ctx,
        viaPattern: meta.viaPattern,
      });
    }
  };

  for (const subject of family.subjects) {
    // فرم‌های فارسی — روی نسخه نرمال (فارسی داخل همان متن حفظ می‌شود)
    for (const f of subject.faForms) {
      const c = compileForm(f);
      runRegex(c.re, titleNorm, 'title', 'fa', subject, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
      runRegex(c.re, leadNorm, 'lead', 'fa', subject, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
    }
    // فرم‌های انگلیسی غیرمخفف — روی نسخه نرمال (lowercase)
    for (const f of subject.enForms) {
      if (f.acronym) continue;
      const c = compileForm(f);
      runRegex(c.re, titleNorm, 'title', 'en', subject, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
      runRegex(c.re, leadNorm, 'lead', 'en', subject, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
    }
    // مخفف‌ها — روی نسخه حفظ‌کننده حروف بزرگ + شاهد زمینه
    for (const f of subject.enForms) {
      if (!f.acronym) continue;
      const re = compileAcronym(f);
      runRegex(re, titleCase, 'title', 'en', subject, { weak: !!f.weak, composite: false, ctx: false, form: f.p });
      runRegex(re, leadCase, 'lead', 'en', subject, { weak: !!f.weak, composite: false, ctx: false, form: f.p });
    }
    // الگوها (کد گرید و...)
    for (const pat of subject.patterns ?? []) {
      try {
        const re = new RegExp(pat.re, 'gu');
        if (pat.langs.includes('fa')) {
          runRegex(re, titleNorm, 'title', 'fa', subject, { weak: false, composite: false, ctx: false, form: pat.note ?? 'pattern', viaPattern: pat.note });
          runRegex(re, leadNorm, 'lead', 'fa', subject, { weak: false, composite: false, ctx: false, form: pat.note ?? 'pattern', viaPattern: pat.note });
        }
        if (pat.langs.includes('en')) {
          const reCase = new RegExp(pat.re, 'g');
          runRegex(reCase, titleCase, 'title', 'en', subject, { weak: false, composite: false, ctx: false, form: pat.note ?? 'pattern', viaPattern: pat.note });
          runRegex(reCase, leadCase, 'lead', 'en', subject, { weak: false, composite: false, ctx: false, form: pat.note ?? 'pattern', viaPattern: pat.note });
        }
      } catch {
        rejected.push(`الگوی نامعتبر برای «${subject.fa}»`);
      }
    }
  }

  // فرم‌های سطح خانواده (کشف عمومی بدون محصول مشخص)
  for (const f of family.familyForms?.fa ?? []) {
    const c = compileForm(f);
    runRegex(c.re, titleNorm, 'title', 'fa', null, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
    runRegex(c.re, leadNorm, 'lead', 'fa', null, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
  }
  for (const f of family.familyForms?.en ?? []) {
    if (f.acronym) continue;
    const c = compileForm(f);
    runRegex(c.re, titleNorm, 'title', 'en', null, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
    runRegex(c.re, leadNorm, 'lead', 'en', null, { weak: c.weak, composite: c.composite, ctx: c.ctx, form: c.form });
  }

  if (evidence.length === 0) return { matches: [], rejected };

  // ── نگهبان ۱: مخفف‌ها شاهد زمینه لازم دارند ──
  // شاهد زمینه شیمیایی مشترک + شاهد مخصوص خانواده (مثل steel برای HRC/CRC و rubber برای PBR)
  const familyAcronymCtx = family.acronymContextTerms ?? [];
  const contextTerms = familyAcronymCtx.length > 0 ? [...CHEMICAL_CONTEXT_TERMS, ...familyAcronymCtx] : CHEMICAL_CONTEXT_TERMS;
  const contextOk = hasContext(combinedNorm, contextTerms);
  if (!contextOk) {
    for (let i = evidence.length - 1; i >= 0; i--) {
      // شواهد غیرمخفف حفظ می‌شوند؛ مخفف‌ها بدون زمینه رد می‌شوند
      if (isAcronymEvidence(family, evidence[i])) {
        rejected.push(`مخفف «${evidence[i].phrase}» بدون شاهد زمینه شیمیایی رد شد`);
        evidence.splice(i, 1);
      }
    }
  }

  // ── نگهبان ۲: شاهد زمینه موضوعی (LR2، heavy fraction و...) ──
  const subjectByKey = new Map(family.subjects.map((s) => [s.key, s]));
  for (let i = evidence.length - 1; i >= 0; i--) {
    const ev = evidence[i];
    const s = subjectByKey.get(ev.subjectKey);
    const needCtx = (s?.contextTerms && s.contextTerms.length > 0) || ev.ctx;
    if (needCtx) {
      const terms = s?.contextTerms;
      if (!hasContext(combinedNorm, terms)) {
        rejected.push(`برچسب «${s?.fa ?? ev.subjectKey}» بدون شاهد زمینه لازم رد شد (عبارت: ${ev.phrase})`);
        evidence.splice(i, 1);
      }
    }
  }

  if (evidence.length === 0) return { matches: [], rejected };

  // ── نگهبان ۳: نام مرکب — اجزای داخل نام برچسب نمی‌گیرند ──
  const composites = evidence.filter((e) => e.composite);
  for (const comp of composites) {
    for (let i = evidence.length - 1; i >= 0; i--) {
      const ev = evidence[i];
      if (ev.subjectKey === comp.subjectKey) continue; // فرم‌های خودِ موضوع مرکب حفظ می‌شوند
      if (ev.start >= comp.start && ev.end <= comp.end) {
        rejected.push(`«${ev.phrase}» جزء نام مرکب «${comp.phrase}» است و برچسب جدا نمی‌گیرد`);
        evidence.splice(i, 1);
      }
    }
  }

  // ── نگهبان ۴: اصطلاح چتر خانواده — داخل تطبیق فرزند برچسب جدا نمی‌گیرد ──
  for (let i = evidence.length - 1; i >= 0; i--) {
    const ev = evidence[i];
    if (ev.kind === 'family') {
      // برچسب سطح خانواده داخل هر تطبیق مشخص‌ترِ همان خانواده معنا ندارد
      const inside = evidence.some((o) => o.subjectKey !== ev.subjectKey && o.kind !== 'family' && ev.start >= o.start && ev.end <= o.end);
      if (inside) {
        rejected.push(`برچسب خانواده «${ev.phrase}» داخل تطبیق مشخص‌تر ثبت نشد`);
        evidence.splice(i, 1);
      }
      continue;
    }
    const s = subjectByKey.get(ev.subjectKey);
    if (s?.familyGeneric) {
      const descKeys = desc.get(s.key) ?? [];
      const insideDescendant = evidence.some(
        (o) => o.subjectKey !== s.key && descKeys.includes(o.subjectKey) && ev.start >= o.start && ev.end <= o.end,
      );
      if (insideDescendant) {
        rejected.push(`«${s.fa}» اصطلاح چتر است — داخل تطبیق گرید/نوع مشخص برچسب جدا نمی‌گیرد (${ev.phrase})`);
        evidence.splice(i, 1);
      }
    }
  }

  // ── نگهبان ۵: همپوشانی همان موضوع — طولانی‌ترین شاهد ──
  const bySubject = new Map<string, RawEvidence[]>();
  for (const ev of evidence) {
    const arr = bySubject.get(ev.subjectKey) ?? [];
    arr.push(ev);
    bySubject.set(ev.subjectKey, arr);
  }
  const kept: RawEvidence[] = [];
  for (const [, arr] of bySubject) {
    arr.sort((a, b) => b.end - b.start - (a.end - a.start)); // طولانی‌تر اول
    const chosen: RawEvidence[] = [];
    for (const ev of arr) {
      if (!chosen.some((c) => ev.start < c.end && c.start < ev.end)) chosen.push(ev);
    }
    chosen.sort((a, b) => (a.field === 'title' ? -1 : 1) - (b.field === 'title' ? -1 : 1) || a.start - b.start);
    kept.push(...chosen.slice(0, 4));
  }

  // ── نگهبان ۶: تطبیق ضعیف + نگهبان موضوعی (diesel خودرو) ──
  for (const [key, arr] of [...bySubject.entries()]) {
    const s = subjectByKey.get(key);
    const guard = s?.negativeGuardTerms;
    if (guard && guard.length > 0 && arr.every((e) => e.weak) && arr.some((e) => kept.includes(e))) {
      const guardHit = guard.some((g) => combinedNorm.includes(normalizeCommodityText(g)));
      if (guardHit) {
        for (const ev of arr) {
          const idx = kept.indexOf(ev);
          if (idx >= 0) kept.splice(idx, 1);
        }
        rejected.push(`برچسب «${s?.fa}» فقط با تطبیق ضعیف (${arr.map((e) => e.phrase).join('، ')}) و زمینه خودرو رد شد`);
      }
    }
  }

  if (kept.length === 0) return { matches: [], rejected };

  const matches: ProductMatch[] = kept.map((ev) => {
    const s = subjectByKey.get(ev.subjectKey);
    return {
      subjectKey: ev.subjectKey,
      label: s ? s.fa : family.shortLabel,
      kind: ev.kind,
      familyKey: family.key,
      familyTitle: family.title,
      lang: ev.lang,
      phrase: ev.phrase,
      form: ev.form,
      field: ev.field,
      weak: ev.weak,
      note: ev.viaPattern,
    };
  });

  return { matches, rejected };
}

function isAcronymEvidence(family: GlossaryFamily, ev: RawEvidence): boolean {
  const s = family.subjects.find((x) => x.key === ev.subjectKey);
  if (!s) return false;
  // فرم مخفف با متن اصلی (حروف بزرگ) مقایسه می‌شود
  return [...s.enForms, ...s.faForms].some((f) => f.acronym && f.p.trim() === ev.form.trim());
}
