import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** دانلود فایل TXT تولیدشده (UTF-8) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const output = await db.editorialOutput.findUnique({ where: { id: Number(id) } });
    if (!output) return NextResponse.json({ error: 'فایل یافت نشد' }, { status: 404 });
    return new Response('\ufeff' + output.fileContent, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${output.fileName.replace(/[^\w.\-]/g, '_')}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    console.error('[api/editorial/output] error', e);
    return NextResponse.json({ error: 'خطای داخلی' }, { status: 500 });
  }
}
