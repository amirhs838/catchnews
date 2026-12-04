import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MEDIA_DIR = resolveMediaDir();
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const VIDEO_EXT = new Set(['mp4', 'webm', 'mov', 'm4v']);
const MAX_IMAGE = 10 * 1024 * 1024; // 10MB
const MAX_VIDEO = 120 * 1024 * 1024; // 120MB

/**
 * ریشه پروژه را پیدا می‌کند — در حالت standalone سرور از داخل .next/standalone اجرا می‌شود؛
 * فایل‌های آپلودی باید در public ریشه پروژه ذخیره شوند تا با build از بین نروند.
 */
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

/** POST /api/newsroom/[id]/upload — آپلود تصویر/ویدیو توسط ادمین (فرم multipart) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const form = await req.formData();
    const file = form.get('file') as File | null;
    const kind = String(form.get('kind') ?? 'image');
    if (!file) return NextResponse.json({ error: 'فایلی ارسال نشده است' }, { status: 400 });

    const ext = (file.name.split('.').pop() ?? '').toLowerCase();
    const isImage = kind === 'image' && IMAGE_EXT.has(ext);
    const isVideo = kind === 'video' && VIDEO_EXT.has(ext);
    if (!isImage && !isVideo) {
      return NextResponse.json({ error: `فرمت مجاز نیست — تصویر: ${[...IMAGE_EXT].join('/')} | ویدیو: ${[...VIDEO_EXT].join('/')}` }, { status: 400 });
    }
    const limit = isImage ? MAX_IMAGE : MAX_VIDEO;
    if (file.size > limit) {
      return NextResponse.json({ error: `حجم فایل بیش از حد مجاز است (حداکثر ${Math.round(limit / 1024 / 1024)}MB)` }, { status: 400 });
    }

    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const safeId = String(Number(id) || 0);
    const fileName = `nw${safeId}-${Date.now()}.${ext}`;
    const buf = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(path.join(MEDIA_DIR, fileName), buf);

    return NextResponse.json({ ok: true, url: `/api/newsroom/media/${fileName}`, kind, size: buf.length });
  } catch (e) {
    console.error('[api/newsroom/upload] error', e);
    return NextResponse.json({ error: 'خطا در آپلود فایل' }, { status: 500 });
  }
}
