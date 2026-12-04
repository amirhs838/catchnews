import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getPublishConfig } from '@/lib/news/newsroom';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEY_URL = 'newsroom_publish_url';
const KEY_TOKEN = 'newsroom_publish_token';

/** GET /api/newsroom/publish-config — تنظیمات endpoint سایت مقصد */
export async function GET() {
  try {
    const cfg = await getPublishConfig();
    return NextResponse.json({ ok: true, url: cfg.url, token: cfg.token });
  } catch (e) {
    console.error('[api/newsroom/publish-config] get error', e);
    return NextResponse.json({ error: 'خطای داخلی' }, { status: 500 });
  }
}

/** PUT /api/newsroom/publish-config — ذخیره آدرس endpoint و توکن برای ارسال خودکار پست‌ها */
export async function PUT(req: NextRequest) {
  try {
    const { url, token } = (await req.json()) as { url?: string; token?: string };
    const data: { key: string; value: string }[] = [];
    if (typeof url === 'string') data.push({ key: KEY_URL, value: url.trim() });
    if (typeof token === 'string') data.push({ key: KEY_TOKEN, value: token.trim() });
    for (const d of data) {
      await db.appSetting.upsert({
        where: { key: d.key },
        create: d,
        update: { value: d.value },
      });
    }
    return NextResponse.json({ ok: true, url: (url ?? '').trim(), token: (token ?? '').trim() });
  } catch (e) {
    console.error('[api/newsroom/publish-config] put error', e);
    return NextResponse.json({ error: 'خطا در ذخیره تنظیمات انتشار' }, { status: 500 });
  }
}
