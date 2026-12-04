import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MEDIA_DIR = resolveMediaDir();
const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
};

/** ریشه پروژه (مطابق upload route) */
function resolveMediaDir(): string {
  const env = process.env.NEWSROOM_MEDIA_DIR;
  if (env) return env;
  let dir = process.cwd();
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(dir, 'prisma', 'schema.prisma'))) return path.join(dir, 'public', 'uploads', 'newsroom');
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.join(process.cwd(), 'public', 'uploads', 'newsroom');
}

/** GET /api/newsroom/media/[name] — ارائه فایل رسانه آپلودشده (ضد path traversal) */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  try {
    const { name } = await params;
    const safe = path.basename(name);
    if (!/^nw\d+-\d+\.[a-z0-9]+$/i.test(safe)) {
      return NextResponse.json({ error: 'نام فایل نامعتبر است' }, { status: 400 });
    }
    const filePath = path.join(MEDIA_DIR, safe);
    if (!fs.existsSync(filePath)) return NextResponse.json({ error: 'فایل یافت نشد' }, { status: 404 });

    const ext = (safe.split('.').pop() ?? '').toLowerCase();
    const type = MIME[ext] ?? 'application/octet-stream';
    const buf = fs.readFileSync(filePath);
    return new Response(new Uint8Array(buf), {
      headers: {
        'Content-Type': type,
        'Content-Length': String(buf.length),
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  } catch (e) {
    console.error('[api/newsroom/media] error', e);
    return NextResponse.json({ error: 'خطای داخلی' }, { status: 500 });
  }
}
