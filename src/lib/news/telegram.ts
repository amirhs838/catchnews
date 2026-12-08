// ─────────────────────────────────────────────────────────────
// Telegram Bot API — ماژول مستقل اتصال به تلگرام
// کلید ربات فقط در Backend (دیتابیس) نگهداری می‌شود و هرگز
// به Frontend/Log ارسال نمی‌گردد.
// مستندات: https://core.telegram.org/bots/api
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { formatJalaliDate, formatTehranTime } from './time';
import type { ArticleDTO } from './types';
import type { ProductMatch } from './product-match';
import type { BotPersian } from './bot-translate';

const API_BASE = 'https://api.telegram.org';

export interface TelegramSettingsData {
  botToken: string;
  chatId: string;
  chatIds: string[]; // چت‌آیدی‌های اضافی — اخبار به همه همزمان ارسال می‌شود
  threadId: number | null;
  groupName: string;
  allowedUserIds: number[];
  autoSend: boolean;
  status: string;
  statusMessage: string;
}

export function maskToken(token: string): string {
  if (!token) return '';
  if (token.length <= 12) return '••••';
  return `${token.slice(0, 6)}••••••${token.slice(-4)}`;
}

export async function getTelegramSettings(): Promise<TelegramSettingsData> {
  const row = await db.telegramSettings.findUnique({ where: { id: 1 } });
  if (!row) {
    const created = await db.telegramSettings.create({ data: { id: 1 } });
    return {
      botToken: '',
      chatId: '',
      chatIds: [],
      threadId: null,
      groupName: '',
      allowedUserIds: [],
      autoSend: true,
      status: 'untested',
      statusMessage: '',
      ...strip(created),
    };
  }
  return strip(row);
}

function strip(row: {
  botToken: string;
  chatId: string;
  chatIds: string;
  threadId: number | null;
  groupName: string;
  allowedUserIds: string;
  autoSend: boolean;
  status: string;
  statusMessage: string;
}): TelegramSettingsData {
  let ids: number[] = [];
  try {
    ids = JSON.parse(row.allowedUserIds || '[]');
  } catch {
    ids = [];
  }
  return {
    botToken: row.botToken,
    chatId: row.chatId,
    chatIds: parseChatIds(row.chatIds),
    threadId: row.threadId,
    groupName: row.groupName,
    allowedUserIds: ids,
    autoSend: row.autoSend,
    status: row.status,
    statusMessage: row.statusMessage,
  };
}

/** پارس لیست چت‌آیدی‌های اضافی (عددی یا @channel) — ورودی: JSON array یا رشته جدا‌شده */
export function parseChatIds(raw: string | null | undefined): string[] {
  const s = String(raw ?? '').trim();
  let parsed: unknown = null;
  if (s.startsWith('[') || s.startsWith('"')) {
    try {
      parsed = JSON.parse(s);
    } catch {
      parsed = null;
    }
  }
  const parts = Array.isArray(parsed) ? parsed.map((c) => String(c)) : s.split(/[\s,،;؛]+/);
  return [...new Set(parts.map((c) => c.trim()).filter(Boolean))];
}

/** همه چت‌های مقصد (چت اصلی + چت‌های اضافی، بدون تکرار) */
export function getConfiguredChats(settings: Pick<TelegramSettingsData, 'chatId' | 'chatIds'>): string[] {
  return [...new Set([settings.chatId, ...(settings.chatIds ?? [])].map((c) => String(c).trim()).filter(Boolean))];
}

export class TelegramError extends Error {
  code: number;
  description: string;
  constructor(code: number, description: string) {
    super(`Telegram ${code}: ${description}`);
    this.code = code;
    this.description = description;
  }
}

/** فراخوانی امن متدهای Bot API — بدون ثبت توکن در لاگ */
export async function callTelegram<T = unknown>(
  method: string,
  payload: Record<string, unknown>,
  timeoutMs = 30000,
): Promise<T> {
  const { botToken } = await getTelegramSettings();
  if (!botToken) throw new TelegramError(0, 'توکن ربات تنظیم نشده است');
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as { ok: boolean; result?: T; error_code?: number; description?: string } | null;
    if (!data) throw new TelegramError(res.status, 'پاسخ نامعتبر از تلگرام');
    if (!data.ok) throw new TelegramError(data.error_code ?? res.status, data.description ?? 'خطای ناشناخته');
    return data.result as T;
  } catch (e) {
    if (e instanceof TelegramError) throw e;
    if ((e as Error).name === 'AbortError') throw new TelegramError(0, 'timeout');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export interface TelegramMessage {
  message_id: number;
  chat: { id: number };
}

export async function sendMessage(
  chatId: string,
  text: string,
  opts: { replyMarkup?: unknown; threadId?: number | null; replyTo?: number | null } = {},
): Promise<TelegramMessage> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
  };
  if (opts.replyMarkup) payload.reply_markup = opts.replyMarkup;
  if (opts.threadId) payload.message_thread_id = opts.threadId;
  if (opts.replyTo) payload.reply_to_message_id = opts.replyTo;
  return callTelegram<TelegramMessage>('sendMessage', payload);
}

export async function editMessageText(
  chatId: string,
  messageId: number,
  text: string,
  opts: { replyMarkup?: unknown } = {},
): Promise<unknown> {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (opts.replyMarkup) payload.reply_markup = opts.replyMarkup;
  return callTelegram('editMessageText', payload);
}

export async function answerCallbackQuery(id: string, text: string, showAlert = false): Promise<void> {
  await callTelegram('answerCallbackQuery', { callback_query_id: id, text, show_alert: showAlert });
}

export async function sendDocument(
  chatId: string,
  fileName: string,
  content: string,
  caption: string,
  opts: { threadId?: number | null; replyTo?: number | null } = {},
): Promise<TelegramMessage> {
  const { botToken } = await getTelegramSettings();
  if (!botToken) throw new TelegramError(0, 'توکن ربات تنظیم نشده است');
  const form = new FormData();
  form.append('chat_id', chatId);
  if (opts.threadId) form.append('message_thread_id', String(opts.threadId));
  if (opts.replyTo) form.append('reply_to_message_id', String(opts.replyTo));
  form.append('caption', caption);
  const blob = new Blob([content], { type: 'text/plain; charset=utf-8' });
  form.append('document', blob, fileName);
  const res = await fetch(`${API_BASE}/bot${botToken}/sendDocument`, { method: 'POST', body: form });
  const data = (await res.json().catch(() => null)) as { ok: boolean; result?: TelegramMessage; description?: string } | null;
  if (!data?.ok) throw new TelegramError(data ? res.status : 0, data?.description ?? 'ارسال فایل ناموفق بود');
  return data.result as TelegramMessage;
}

export interface TelegramUpdate {
  update_id: number;
  callback_query?: {
    id: string;
    from: { id: number; first_name?: string };
    data?: string;
    message?: { message_id: number; chat: { id: number } };
  };
}

/** Long Polling — فقط یک مصرف‌کننده (حلقه سرور) */
export async function getUpdates(offset: number | null, timeoutSec = 0): Promise<TelegramUpdate[]> {
  const payload: Record<string, unknown> = { allowed_updates: ['callback_query'] };
  if (offset) payload.offset = offset;
  const result = await callTelegram<TelegramUpdate[]>('getUpdates', payload, (timeoutSec + 15) * 1000);
  return result ?? [];
}

export async function getMe(): Promise<{ id: number; username: string }> {
  return callTelegram<{ id: number; username: string }>('getMe', {});
}

// ─── قالب پیام اولیه خبر (مطابق استاندارد تحریریه) ────────────

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** تبدیل ارقام لاتین به فارسی برای پیام‌ها */
const toPersianDigits = (s: string | number): string =>
  String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

export function buildArticleMessage(
  article: ArticleDTO,
  keywords: string[],
  evidence?: ProductMatch[],
  persian?: BotPersian | null,
): string {
  const kw = keywords.join(' | ');
  const sourceName = article.language === 'en' ? article.sourceNameEn || article.sourceName : article.sourceName;
  const pub = article.publishedAtUtc ? new Date(article.publishedAtUtc) : null;
  const dateFa = pub ? formatJalaliDate(pub) : '—';
  const timeFa = pub ? `${formatTehranTime(pub)} به وقت تهران` : '—';
  const leadEn = (article.description || '').trim() || 'لید در دسترس نیست';
  // ترجمه فارسی فقط برای پیام ربات (منبع انگلیسی) — ترجمه پنل دست‌نخورده است
  const useFa = article.language === 'en' && !!persian?.titleFa;
  const titleOut = useFa && persian ? persian.titleFa : article.titleOriginal;
  const leadOut = useFa && persian?.leadFa ? persian.leadFa : leadEn;

  const lines = [
    `🔍 <b>کلمه کلیدی:</b> ${escapeHtml(kw)}`,
    `📰 <b>منبع:</b> ${escapeHtml(sourceName)}`,
    `📅 <b>تاریخ انتشار:</b> ${dateFa}`,
    `⏰ <b>ساعت انتشار:</b> ${timeFa}`,
    ``,
    `<b>تیتر:</b>`,
    escapeHtml(titleOut),
    ``,
    `<b>لید:</b>`,
    escapeHtml(leadOut),
  ];

  // شواهد برچسب‌گذاری کالایی — عبارت واقعی تطبیق‌خورده از تیتر/لید
  const ev = (evidence ?? []).slice(0, 6);
  if (ev.length > 0) {
    lines.push(``, `<b>🏷 برچسب‌های کالا و شواهد:</b>`);
    for (const e of ev) {
      const fieldFa = e.field === 'title' ? 'تیتر' : 'لید';
      const langFa = e.lang === 'fa' ? 'فارسی' : 'انگلیسی';
      const kindFa = e.kind === 'grade' ? 'گرید' : e.kind === 'family' ? 'خانواده' : 'محصول';
      const weakNote = e.weak ? ' — ⚠ نیازمند بررسی موضوع' : '';
      const note = e.note ? ` — ${escapeHtml(e.note)}` : '';
      lines.push(`• «${escapeHtml(e.phrase)}» — ${escapeHtml(e.label)} (${kindFa}، ${fieldFa}، ${langFa})${weakNote}${note}`);
    }
  }

  lines.push(``, `🔗 <a href="${article.canonicalUrl || article.url}">لینک خبر</a>`);
  return lines.join('\n');
}

export function approveKeyboard(deliveryId: number) {
  return {
    inline_keyboard: [
      [
        { text: '✅ قبول', callback_data: `ed:${deliveryId}:a` },
        { text: '❌ رد', callback_data: `ed:${deliveryId}:r` },
      ],
    ],
  };
}

// ─── پیام گروهی (Digest) ─────────────────────────────────────
// وقتی تعداد خبرهای یک تیک زیاد است، به‌جای یک پیام برای هر خبر،
// ۲ یا ۳ خبر در یک پیام ارسال می‌شود؛ هر خبر دکمه تأیید/رد خودش
// را دارد و تصمیم سردبیر همانند حالت تک‌خبری پردازش می‌شود.

export interface DigestEntry {
  deliveryId: number;
  article: ArticleDTO;
  keywords: string[];
  evidence?: ProductMatch[];
  /** ترجمه فارسی تیتر/لید برای پیام ربات (منبع انگلیسی) */
  persian?: BotPersian | null;
}

/** یک بخش خبری داخل پیام گروهی — export برای بازسازی پیام گروهی پس از تصمیم تحریریه */
export function digestEntryBlock(entry: DigestEntry, index: number): string {
  const a = entry.article;
  const pub = a.publishedAtUtc ? new Date(a.publishedAtUtc) : null;
  const timeFa = pub ? `${formatJalaliDate(pub)} ${formatTehranTime(pub)}` : '—';
  const sourceName = a.language === 'en' ? a.sourceNameEn || a.sourceName : a.sourceName;
  // ترجمه فارسی فقط برای پیام ربات (منبع انگلیسی) — ترجمه پنل دست‌نخورده است
  const useFa = a.language === 'en' && !!entry.persian?.titleFa;
  const titleOut = useFa && entry.persian ? entry.persian.titleFa : a.titleOriginal;
  const leadRaw = useFa && entry.persian?.leadFa
    ? entry.persian.leadFa
    : (a.description || '').trim();
  const lead = leadRaw.slice(0, useFa ? 260 : 220);
  const ev = (entry.evidence ?? []).slice(0, 3);
  const evLine = ev.length > 0 ? `🔎 شواهد: ${ev.map((e) => `«${escapeHtml(e.phrase)}»${e.weak ? ' ⚠' : ''}`).join('، ')}` : '';
  const lines = [
    `<b>📰 خبر ${toPersianDigits(index + 1)}</b> — ${escapeHtml(sourceName)} | 🕒 ${timeFa}`,
    `<b><a href="${a.canonicalUrl || a.url}">${escapeHtml(titleOut)}</a></b>`,
    lead ? escapeHtml(lead) : '',
    `🏷 ${escapeHtml(entry.keywords.join(' | '))}`,
    evLine,
  ];
  return lines.filter((l) => l !== '').join('\n');
}

/**
 * ساخت متن + کیبورد پیام گروهی برای ۲ یا ۳ خبر.
 * هر خبر یک ردیف دکمه مستقل دارد (callback_data همان ed:<deliveryId>:a/r).
 */
export function buildDigestMessage(entries: DigestEntry[]): {
  text: string;
  keyboard: { inline_keyboard: { text: string; callback_data: string }[][] };
} {
  const header = `<b>🧾 دسته خبری (${toPersianDigits(entries.length)} خبر)</b>`;
  const blocks: string[] = [header];
  const keyboard: { text: string; callback_data: string }[][] = [];
  entries.forEach((e, i) => {
    blocks.push(digestEntryBlock(e, i));
    blocks.push('────────────');
    keyboard.push([
      { text: `✅ قبول خبر ${toPersianDigits(i + 1)}`, callback_data: `ed:${e.deliveryId}:a` },
      { text: `❌ رد خبر ${toPersianDigits(i + 1)}`, callback_data: `ed:${e.deliveryId}:r` },
    ]);
  });
  // خط جداکننده آخر حذف می‌شود
  if (blocks.length > 1 && blocks[blocks.length - 1] === '────────────') blocks.pop();
  return { text: blocks.join('\n'), keyboard: { inline_keyboard: keyboard } };
}
