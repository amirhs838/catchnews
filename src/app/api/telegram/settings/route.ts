import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getTelegramSettings, getMe, parseChatIds } from '@/lib/news/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * تنظیمات اتصال تلگرام
 * GET: توکن فقط ماسک‌شده برمی‌گردد — کلید کامل هرگز به Frontend نمی‌رود.
 * POST: ذخیره تنظیمات (توکن فقط اگر مقدار جدید فرستاده شود).
 */
export async function GET() {
  const s = await getTelegramSettings();
  let botUsername: string | null = null;
  if (s.botToken && s.status === 'ok') {
    try {
      botUsername = (await getMe()).username;
    } catch {
      botUsername = null;
    }
  }
  return NextResponse.json({
    configured: !!(s.botToken && s.chatId),
    botTokenMasked: s.botToken ? s.botToken.slice(0, 6) + '••••••' : '',
    hasToken: !!s.botToken,
    chatId: s.chatId,
    chatIds: s.chatIds,
    threadId: s.threadId,
    groupName: s.groupName,
    allowedUserIds: s.allowedUserIds,
    autoSend: s.autoSend,
    status: s.status,
    statusMessage: s.statusMessage,
    botUsername,
  });
}

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as Record<string, unknown>;
    const data: Record<string, unknown> = {};
    if (b.botToken !== undefined && String(b.botToken).trim() !== '') data.botToken = String(b.botToken).trim();
    if (b.chatId !== undefined) data.chatId = String(b.chatId).trim();
    if (b.chatIds !== undefined) {
      // ورودی می‌تواند آرایه یا رشته جدا‌شده با خط جدید/کاما باشد؛ چت اصلی خودکار حذف تکرار می‌شود
      const raw = Array.isArray(b.chatIds) ? b.chatIds.map(String).join('\n') : String(b.chatIds);
      data.chatIds = JSON.stringify(parseChatIds(raw));
    }
    if (b.groupName !== undefined) data.groupName = String(b.groupName).slice(0, 120);
    if (b.autoSend !== undefined) data.autoSend = !!b.autoSend;
    if (b.threadId !== undefined) {
      const t = String(b.threadId).trim();
      data.threadId = t && Number.isFinite(Number(t)) ? Math.floor(Number(t)) : null;
    }
    if (b.allowedUserIds !== undefined) {
      const ids = String(b.allowedUserIds)
        .split(/[\s,،;؛]+/)
        .map((x) => Number(x.trim()))
        .filter((x) => Number.isFinite(x) && x > 0);
      data.allowedUserIds = JSON.stringify([...new Set(ids)]);
    }
    await db.telegramSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[api/telegram/settings] error', e);
    return NextResponse.json({ error: 'خطا در ذخیره تنظیمات تلگرام' }, { status: 500 });
  }
}
