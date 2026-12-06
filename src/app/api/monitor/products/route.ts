import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { COMMODITY_FAMILIES, type GlossarySubject } from '@/lib/news/commodity-glossary';
import type { ProductMatch } from '@/lib/news/product-match';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─────────────────────────────────────────────────────────────
// پوشش محصولات کالایی — دید تحریریه
// برای هر محصول/گرید: اخبار منتشرشده در رسانه‌های فارسی و انگلیسی،
// دلیل انتخاب هر خبر (عبارت واقعی تطبیق‌خورده از تیتر/لید) و گرید مشخص.
// ─────────────────────────────────────────────────────────────

interface EvidenceArticle {
  id: number;
  titleOriginal: string;
  sourceId: string;
  sourceDomain: string;
  language: string;
  url: string;
  publishedAtUtc: string | null;
  evidence: { phrase: string; field: string; lang: string; weak: boolean; label: string; kind: string }[];
}

interface SubjectCoverage {
  key: string;
  label: string;
  kind: string;
  familyKey: string;
  familyTitle: string;
  counts: { fa: number; en: number; total: number };
  lastAt: string | null;
  articles: EvidenceArticle[];
}

export async function GET(req: NextRequest) {
  try {
    const days = Math.max(1, Math.min(90, Number(req.nextUrl.searchParams.get('days') ?? 7) || 7));
    const familyParam = req.nextUrl.searchParams.get('family');
    const limit = Math.max(50, Math.min(2000, Number(req.nextUrl.searchParams.get('limit') ?? 800) || 800));

    const since = new Date(Date.now() - days * 24 * 3600_000);
    const articles = await db.article.findMany({
      where: { labelEvidence: { not: null }, lastSeenAt: { gte: since } },
      orderBy: { lastSeenAt: 'desc' },
      take: limit,
      select: { id: true, titleOriginal: true, sourceId: true, sourceDomain: true, language: true, url: true, publishedAtUtc: true, labelEvidence: true, lastSeenAt: true },
    });

    // هر موضوع به‌صورت مستقل گزارش می‌شود؛ اخبار چندکالایی در همه موضوعاتِ
    // دارای شاهد می‌آیند ولی هر خبر فقط یک بار به هر مقصد تلگرام رفته است
    const coverage = new Map<string, SubjectCoverage>();
    for (const family of COMMODITY_FAMILIES) {
      if (familyParam && family.key !== familyParam) continue;
      for (const s of family.subjects) {
        coverage.set(s.key, {
          key: s.key,
          label: s.fa,
          kind: s.kind,
          familyKey: family.key,
          familyTitle: family.title,
          counts: { fa: 0, en: 0, total: 0 },
          lastAt: null,
          articles: [],
        });
      }
    }

    let parsedArticles = 0;
    for (const a of articles) {
      let rows: ProductMatch[] = [];
      try {
        rows = a.labelEvidence ? (JSON.parse(a.labelEvidence) as ProductMatch[]) : [];
      } catch {
        continue;
      }
      if (rows.length === 0) continue;
      parsedArticles++;
      const seenForArticle = new Set<string>();
      for (const ev of rows) {
        if (seenForArticle.has(ev.subjectKey)) continue; // هر خبر یک بار در هر موضوع
        seenForArticle.add(ev.subjectKey);
        const cov = coverage.get(ev.subjectKey);
        if (!cov) continue;
        cov.counts.total++;
        if (a.language === 'fa') cov.counts.fa++;
        else cov.counts.en++;
        const at = (a.publishedAtUtc ?? a.lastSeenAt)?.toISOString() ?? null;
        if (at && (!cov.lastAt || at > cov.lastAt)) cov.lastAt = at;
        if (cov.articles.length < 12) {
          cov.articles.push({
            id: a.id,
            titleOriginal: a.titleOriginal,
            sourceId: a.sourceId,
            sourceDomain: a.sourceDomain,
            language: a.language,
            url: a.url,
            publishedAtUtc: (a.publishedAtUtc ?? null)?.toISOString() ?? null,
            evidence: rows
              .filter((e) => e.subjectKey === ev.subjectKey)
              .map((e) => ({ phrase: e.phrase, field: e.field, lang: e.lang, weak: e.weak, label: e.label, kind: e.kind })),
          });
        }
      }
    }

    // مرتب‌سازی: موضوعات با خبر تازه‌تر اول
    const items = [...coverage.values()].sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));

    return NextResponse.json({
      ok: true,
      days,
      parsedArticles,
      items,
    });
  } catch (e) {
    console.error('[api/monitor/products] error', e);
    return NextResponse.json({ ok: false, items: [] }, { status: 500 });
  }
}
