import Link from 'next/link';
import { ArrowRight, BookOpen, Cable, CheckCheck, KeyRound, ListChecks, Send, ShieldCheck, Download } from 'lucide-react';

export const metadata = {
  title: 'راهنمای اتصال نیوزروم به سایت — پتروتایمز',
};

// ─── اجزای کمکی صفحه راهنما ──────────────────────────────────

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm" aria-labelledby={`sec-${title}`}>
      <h2 id={`sec-${title}`} className="mb-3 flex items-center gap-2 text-[15px] font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">{icon}</span>
        {title}
      </h2>
      <div className="space-y-3 text-[13px] leading-7 text-foreground/90">{children}</div>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre
      dir="ltr"
      className="overflow-x-auto rounded-lg border bg-zinc-950 p-4 text-left text-[12px] leading-6 text-zinc-100"
      style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
    >
      {children}
    </pre>
  );
}

function Endpoint({ children }: { children: string }) {
  return (
    <code dir="ltr" className="inline-block rounded bg-muted px-2 py-0.5 text-left text-[12px] text-foreground">
      {children}
    </code>
  );
}

function Step({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-bold text-primary-foreground">
        {n}
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 text-[12.5px] leading-6 text-muted-foreground">{children}</div>}
      </div>
    </li>
  );
}

// ─── صفحه راهنمای اتصال ──────────────────────────────────────

export default function NewsroomIntegrationPage() {
  const payloadExample = `{
  "post": {
    "rotitle": "قیمت نفت در بازار جهانی",
    "title": "تیتر نهایی کامل خبر",
    "lead": "لید خبر — یک یا دو جمله خلاصه (۳۰ تا ۶۰ واژه)",
    "content_html": "<p>پاراگراف اول...</p><h3>میان‌تیتر</h3><p>ادامه خبر...</p>",
    "content_text": "متن کامل خبر بدون تگ HTML",
    "excerpt": "چکیده کوتاه (حداکثر ۳۰۰ کاراکتر)",
    "category": "انرژی",
    "tags": ["نفت", "اوپک", "پتروتایمز"],
    "seo": {
      "meta_title": "عنوان سئو تا ۶۰ کاراکتر",
      "meta_description": "توضیحات متا تا ۱۶۰ کاراکتر",
      "meta_keywords": ["نفت", "قیمت نفت"],
      "focus_keyword": "قیمت نفت",
      "slug": "oil-price-today"
    },
    "media": {
      "image_url": "https://.../image.jpg",
      "image_alt": "توضیح تصویر",
      "video_url": ""
    },
    "source": {
      "url": "https://shana.ir/news/...",
      "name": "شانا",
      "domain": "shana.ir",
      "published_at_utc": "2026-01-01T08:30:00.000Z",
      "language": "fa"
    }
  },
  "meta": {
    "generated_by": "PetroTimes Newsroom",
    "newsroom_id": 42,
    "published_at": "2026-01-01T10:00:00.000Z",
    "quality_score": 92
  }
}`;

  const curlTest = `# تست اتصال (ping) — از هر جایی قابل اجراست:
curl -X POST https://YOUR-SITE.COM/api/newsroom-webhook \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_SECRET_TOKEN" \\
  -H "X-Newsroom-Token: YOUR_SECRET_TOKEN" \\
  -d '{"ping": true, "type": "connection_test", "source": "PetroTimes Newsroom", "timestamp": "2026-01-01T10:00:00.000Z"}'

# پاسخ مورد انتظار: HTTP 200 یا 201 با بدنه زیر
# {"ok": true}`;

  const phpSample = `<?php
// newsroom-webhook.php — گیرنده وبوک نیوزروم (PHP خام)
// روی سرور سایت خودتان قرار دهید و آدرس آن را در نیوزروم ثبت کنید.

header('Content-Type: application/json; charset=utf-8');

$TOKEN = 'YOUR_SECRET_TOKEN'; // همان توکنی که در نیوزروم ثبت می‌کنید

// ── ۱) احراز هویت ──
$headerToken = '';
if (isset($_SERVER['HTTP_X_NEWSROOM_TOKEN'])) {
    $headerToken = $_SERVER['HTTP_X_NEWSROOM_TOKEN'];
} elseif (isset($_SERVER['HTTP_AUTHORIZATION'])) {
    $headerToken = trim(str_ireplace('Bearer', '', $_SERVER['HTTP_AUTHORIZATION']));
}
if (!hash_equals($TOKEN, $headerToken)) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'invalid token']);
    exit;
}

// ── ۲) خواندن بدنه ──
$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'invalid json']);
    exit;
}

// ── ۳) ping تست اتصال ──
if (!empty($body['ping'])) {
    echo json_encode(['ok' => true, 'pong' => true]);
    exit;
}

// ── ۴) ذخیره پست ──
$post = $body['post'] ?? [];
$meta = $body['meta'] ?? [];
$newsroomId = (int)($meta['newsroom_id'] ?? 0);

if (!$newsroomId || empty($post['title'])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'missing post.title or meta.newsroom_id']);
    exit;
}

// جلوگیری از درج تکراری: newsroom_id باید یکتا باشد
// (نمونه با فایل JSON — در عمل به دیتابیس خودتان متصل کنید)
$store = __DIR__ . '/newsroom-posts.json';
$posts = is_file($store) ? (json_decode(file_get_contents($store), true) ?: []) : [];
if (isset($posts[$newsroomId])) {
    echo json_encode(['ok' => true, 'duplicate' => true, 'id' => $newsroomId]);
    exit;
}
$posts[$newsroomId] = ['received_at' => date('c'), 'post' => $post];
file_put_contents($store, json_encode($posts, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

// TODO: درج در دیتابیس/مدل محتوای سایت شما از $post استفاده می‌کند:
//   title        → تیتر
//   lead         → لید (خلاصه)
//   content_html → بدنه کامل (HTML آماده)
//   category     → دسته‌بندی
//   tags         → آرایه برچسب‌ها
//   seo          → فیلدهای سئو (slug, meta_title, ...)
//   media.image_url → تصویر شاخص

echo json_encode(['ok' => true, 'id' => $newsroomId]);`;

  const wpSample = `<?php
/*
 * راهنمای اتصال نیوزروم به سایت — بخش وردپرس
 * این کد را در functions.php قالب (یا یک افزونه کوچک) قرار دهید.
 * آدرس endpoint نهایی می‌شود: https://YOUR-SITE.COM/wp-json/newsroom/v1/post
 */

add_action('rest_api_init', function () {
    register_rest_route('newsroom/v1', '/post', [
        'methods'  => 'POST',
        'callback' => 'petrotimes_newsroom_receiver',
        'permission_callback' => 'petrotimes_newsroom_auth',
    ]);
});

// احراز هویت با توکن مشترک
function petrotimes_newsroom_auth(WP_REST_Request $request) {
    $token = $request->get_header('x-newsroom-token');
    if (!$token) {
        $auth = $request->get_header('authorization');
        if ($auth && stripos($auth, 'bearer ') === 0) $token = trim(substr($auth, 7));
    }
    return $token && hash_equals('YOUR_SECRET_TOKEN', $token);
}

// ping تست اتصال — بخشی از callback اصلی انجام می‌شود (بدنه ping تشخیص داده می‌شود)

function petrotimes_newsroom_receiver(WP_REST_Request $request) {
    $body = $request->get_json_params();

    // ping تست اتصال — نیوزروم برای «تست اتصال» این را می‌فرستد
    if (!empty($body['ping'])) {
        return new WP_REST_Response(['ok' => true, 'pong' => true], 200);
    }

    $post = $body['post'] ?? [];
    $meta = $body['meta'] ?? [];
    $newsroomId = (int)($meta['newsroom_id'] ?? 0);

    if (!$newsroomId || empty($post['title'])) {
        return new WP_Error('bad_request', 'missing post.title or meta.newsroom_id', ['status' => 400]);
    }

    // جلوگیری از درج تکراری — بر اساس meta.newsroom_id
    $existing = get_posts([
        'post_type'  => 'post',
        'meta_key'   => 'newsroom_id',
        'meta_value' => $newsroomId,
        'posts_per_page' => 1,
        'fields'     => 'ids',
        'post_status'=> 'any',
    ]);
    if (!empty($existing)) {
        return new WP_REST_Response(['ok' => true, 'duplicate' => true, 'post_id' => $existing[0]], 200);
    }

    // ساخت پست
    $postData = [
        'post_title'   => wp_strip_all_tags($post['title'] ?? ''),
        'post_content' => $post['content_html'] ?? '',
        'post_excerpt' => $post['lead'] ?? ($post['excerpt'] ?? ''),
        'post_status'  => 'publish',
        'post_type'    => 'post',
    ];
    if (!empty($post['seo']['slug'])) $postData['post_name'] = sanitize_title($post['seo']['slug']);

    $postId = wp_insert_post($postData);
    if (is_wp_error($postId)) {
        return new WP_Error('insert_failed', $postId->get_error_message(), ['status' => 500]);
    }

    // دسته‌بندی
    if (!empty($post['category'])) {
        $cat = get_cat_ID($post['category']);
        if (!$cat) $cat = wp_create_category($post['category']);
        if ($cat) wp_set_post_categories($postId, [$cat]);
    }

    // برچسب‌ها
    if (!empty($post['tags']) && is_array($post['tags'])) {
        wp_set_post_tags($postId, $post['tags'], false);
    }

    // متای خبری نیوزروم
    update_post_meta($postId, 'newsroom_id', $newsroomId);
    update_post_meta($postId, 'newsroom_source_name', $post['source']['name'] ?? '');
    update_post_meta($postId, 'newsroom_source_url', $post['source']['url'] ?? '');

    // سئو — Yoast یا RankMath در صورت نصب
    if (!empty($post['seo'])) {
        if (defined('WPSEO_VERSION')) {
            update_post_meta($postId, '_yoast_wpseo_title', $post['seo']['meta_title'] ?? '');
            update_post_meta($postId, '_yoast_wpseo_metadesc', $post['seo']['meta_description'] ?? '');
            update_post_meta($postId, '_yoast_wpseo_focuskw', $post['seo']['focus_keyword'] ?? '');
        }
        if (defined('RANK_MATH_VERSION')) {
            update_post_meta($postId, 'rank_math_title', $post['seo']['meta_title'] ?? '');
            update_post_meta($postId, 'rank_math_description', $post['seo']['meta_description'] ?? '');
            update_post_meta($postId, 'rank_math_focus_keyword', $post['seo']['focus_keyword'] ?? '');
        }
    }

    // تصویر شاخص از image_url (اختیاری — دانلود و اتصال به رسانه)
    if (!empty($post['media']['image_url'])) {
        require_once ABSPATH . 'wp-admin/includes/media.php';
        require_once ABSPATH . 'wp-admin/includes/file.php';
        require_once ABSPATH . 'wp-admin/includes/image.php';
        $attId = media_sideload_image($post['media']['image_url'], $postId, $post['media']['image_alt'] ?? null, 'id');
        if (!is_wp_error($attId)) set_post_thumbnail($postId, $attId);
    }

    return new WP_REST_Response([
        'ok'      => true,
        'post_id' => $postId,
        'url'     => get_permalink($postId),
    ], 201);
}`;

  const nodeSample = `// server.js — گیرنده وبوک نیوزروم (Node.js / Express)
const express = require('express');
const app = express();
app.use(express.json({ limit: '2mb' }));

const TOKEN = 'YOUR_SECRET_TOKEN'; // همان توکنی که در نیوزروم ثبت می‌کنید

function auth(req) {
  const t = req.headers['x-newsroom-token'] ||
    (req.headers.authorization && req.headers.authorization.replace(/^Bearer\\s+/i, ''));
  return t === TOKEN;
}

app.post('/api/newsroom-webhook', (req, res) => {
  if (!auth(req)) return res.status(401).json({ ok: false, error: 'invalid token' });

  const body = req.body || {};

  // ping تست اتصال
  if (body.ping) return res.json({ ok: true, pong: true });

  const post = body.post || {};
  const meta = body.meta || {};
  if (!meta.newsroom_id || !post.title) {
    return res.status(400).json({ ok: false, error: 'missing post.title or meta.newsroom_id' });
  }

  // TODO: درج در دیتابیس سایت شما — قبل از درج newsroom_id را چک کنید تا تکراری نشود
  console.log('post received:', meta.newsroom_id, post.title);

  res.status(201).json({ ok: true, id: meta.newsroom_id });
});

app.listen(8080, () => console.log('newsroom webhook ready'));`;

  const pullSample = `# روش Pull — سایت هر ۵ دقیقه پست‌های جدید را می‌خواند:
curl "http://84.234.31.161/api/newsroom/published?token=YOUR_SECRET_TOKEN&limit=20"

# فقط پست‌های بعد از یک زمان مشخص (ISO 8601):
curl "http://84.234.31.161/api/newsroom/published?token=YOUR_SECRET_TOKEN&since=2026-01-01T00:00:00Z"

# پاسخ نمونه:
# {
#   "ok": true,
#   "count": 2,
#   "items": [
#     {
#       "id": 42,
#       "headline": "تیتر خبر",
#       "slug": "oil-price",
#       "published_at": "2026-01-01T10:00:00.000Z",
#       "payload": { "post": {...}, "meta": {...} }
#     }
#   ],
#   "cursor": "2026-01-01T10:00:00.000Z"
# }
#
# نکته: آخرین cursor را ذخیره کنید و در فراخوانی بعدی به‌عنوان since بفرستید
# تا فقط پست‌های جدید برگردند. پیش از درج، meta.newsroom_id را چک کنید.`;

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-3 px-4">
          <Link href="/newsroom" className="flex items-center gap-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground">
            <ArrowRight className="h-4 w-4" aria-hidden /> بازگشت به نیوزروم
          </Link>
          <div className="mr-auto flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <BookOpen className="h-4 w-4" aria-hidden />
            </span>
            <h1 className="text-[14px] font-bold">راهنمای اتصال نیوزروم به سایت</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-4 px-4 py-6">
        {/* مقدمه */}
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-5">
          <h2 className="mb-2 flex items-center gap-2 text-[15px] font-bold">
            <Cable className="h-5 w-5 text-primary" aria-hidden /> خلاصه کار برای کارشناس سایت
          </h2>
          <p className="text-[13px] leading-7 text-foreground/90">
            نیوزروم پتروتایمز (این سامانه) اخبار تأییدشده و بازنویسی‌شده تحریریه را با یک درخواست POST به سایت شما می‌فرستد.
            کاری که باید انجام شود: <strong>یک endpoint ساده روی سایت بسازید</strong> که JSON را بگیرد و پست را درج کند.
            هیچ پکیجی لازم نیست؛ کد آماده PHP / وردپرس / Node.js در همین صفحه موجود است — کپی و تنظیم توکن کافی است.
          </p>
          <ul className="mt-3 space-y-1.5 text-[12.5px] leading-6 text-muted-foreground">
            <li className="flex gap-2"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> گیرنده باید برای هر POST (حتی ping) پاسخ <strong>2xx</strong> با بدنه <Endpoint>{'{'}&quot;ok&quot;: true{'}'}</Endpoint> بدهد</li>
            <li className="flex gap-2"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> توکن از دو هدر <Endpoint>Authorization: Bearer TOKEN</Endpoint> و <Endpoint>X-Newsroom-Token: TOKEN</Endpoint> ارسال می‌شود</li>
            <li className="flex gap-2"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> برای جلوگیری از درج تکراری، <Endpoint>meta.newsroom_id</Endpoint> را چک کنید</li>
            <li className="flex gap-2"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> اگر وبوک ممکن نیست، روش دوم (Pull API) هم فعال است — بخش «روش دوم» را ببینید</li>
          </ul>
        </div>

        {/* گام‌های نصب */}
        <Section icon={<ListChecks className="h-4 w-4" aria-hidden />} title="گام‌های نصب (روی سمت سایت)">
          <ol className="space-y-3">
            <Step n={1} title="endpoint گیرنده را بسازید">
              یکی از کدهای آماده بخش «کدهای آماده» را روی سایت پیاده کنید؛ آدرس نهایی مثلاً
              <Endpoint>https://YOUR-SITE.COM/api/newsroom-webhook</Endpoint> خواهد بود.
            </Step>
            <Step n={2} title="توکن مشترک را انتخاب کنید">
              یک رشته تصادفی قوی (حداقل ۳۲ کاراکتر) بسازید و هم در کد گیرنده و هم در نیوزروم ثبت کنید — مثلاً:
              <Endpoint>openssl rand -hex 32</Endpoint>
            </Step>
            <Step n={3} title="در نیوزروم ثبت و تست کنید">
              در نیوزروم از دکمه «تنظیمات انتشار»، آدرس endpoint و توکن را ذخیره کنید و دکمه
              <strong> «تست اتصال»</strong> را بزنید — پاسخ سبز یعنی خط آماده است.
            </Step>
            <Step n={4} title="یک پست آزمایشی">
              در نیوزروم یک خبر را باز کنید، فیلدها را تکمیل و «ایجاد پست» را بزنید — پست باید روی سایت ظاهر شود.
            </Step>
          </ol>
        </Section>

        {/* مشخصات درخواست */}
        <Section icon={<Send className="h-4 w-4" aria-hidden />} title="مشخصات درخواستی که سایت دریافت می‌کند (روش اول: Webhook)">
          <div className="space-y-2">
            <p>
              <strong>متد:</strong> <Endpoint>POST</Endpoint> — <strong>بدنه:</strong> <Endpoint>application/json</Endpoint> با UTF-8
            </p>
            <p>
              <strong>هدرها:</strong>
            </p>
            <Code>{`Content-Type: application/json
Authorization: Bearer YOUR_SECRET_TOKEN
X-Newsroom-Token: YOUR_SECRET_TOKEN   // هدر جایگزین برای راحتی در PHP`}</Code>
            <p>
              <strong>پینگ تست اتصال:</strong> دکمه «تست اتصال» نیوزروم بدنه زیر را می‌فرستد؛ گیرنده باید آن را تشخیص دهد و فقط
              <Endpoint>{'{'}&quot;ok&quot;: true{'}'}</Endpoint> برگرداند:
            </p>
            <Code>{`{
  "ping": true,
  "type": "connection_test",
  "source": "PetroTimes Newsroom",
  "timestamp": "2026-01-01T10:00:00.000Z"
}`}</Code>
            <p>
              <strong>بدنه کامل پست</strong> (هر خبری که دکمه «ایجاد پست» می‌خورد):
            </p>
            <Code>{payloadExample}</Code>
            <p className="text-[12.5px] text-muted-foreground">
              توضیح فیلدها: <strong>content_html</strong> بدنه آماده نمایش است (پاراگراف <code dir="ltr">&lt;p&gt;</code> و میان‌تیتر <code dir="ltr">&lt;h3&gt;</code>)؛
              <strong> lead</strong> لید خبری است؛ <strong>seo.slug</strong> پیشنهاد لینک یکتا؛ <strong>source</strong> مشخصات خبر اصلی برای ارجاع؛
              <strong> media.image_url</strong> تصویر شاخص پیشنهادی. همه زمان‌ها UTC هستند.
            </p>
            <p>
              <strong>پاسخ مورد انتظار:</strong> کد وضعیت <strong>2xx</strong> و بدنه JSON با <Endpoint>&quot;ok&quot;: true</Endpoint>؛ اگر لینک پست ساخته شد در فیلد <Endpoint>url</Endpoint> برگردانید — نیوزروم آن را نتیجه انتشار ذخیره می‌کند:
            </p>
            <Code>{`{ "ok": true, "post_id": 123, "url": "https://YOUR-SITE.COM/news/oil-price" }`}</Code>
          </div>
        </Section>

        {/* روش دوم */}
        <Section icon={<Download className="h-4 w-4" aria-hidden />} title="روش دوم: خواندن پست‌ها از نیوزروم (Pull API)">
          <p>
            اگر ساخت endpoint روی سایت ممکن نیست یا می‌خواهید کنترل کامل با سایت باشد، سایت می‌تواند پست‌های «ایجادشده» را
            مستقیم از نیوزروم بخواند. این روش توکن اجباری دارد (توکن باید در «تنظیمات انتشار» نیوزروم ثبت شده باشد).
          </p>
          <p>
            <strong>آدرس:</strong> <Endpoint>GET http://84.234.31.161/api/newsroom/published</Endpoint>
          </p>
          <p className="text-[12.5px] text-muted-foreground">پارامترها: <Endpoint>token</Endpoint> (اجباری)، <Endpoint>since</Endpoint> (ISO — فقط جدیدترها)، <Endpoint>limit</Endpoint> (۱..۱۰۰، پیش‌فرض ۲۰)، <Endpoint>id</Endpoint> (یک خبر خاص)</p>
          <Code>{pullSample}</Code>
        </Section>

        {/* کدهای آماده */}
        <Section icon={<Cable className="h-4 w-4" aria-hidden />} title="کدهای آماده گیرنده (کپی کنید)">
          <p className="font-semibold">الف) PHP خام — فایل newsroom-webhook.php</p>
          <Code>{phpSample}</Code>

          <p className="mt-4 font-semibold">ب) وردپرس — به functions.php قالب اضافه کنید</p>
          <p className="text-[12.5px] text-muted-foreground">
            آدرس endpoint: <Endpoint>https://YOUR-SITE.COM/wp-json/newsroom/v1/post</Endpoint> — دسته، برچسب، سئو (Yoast/RankMath) و تصویر شاخص خودکار ست می‌شود.
          </p>
          <Code>{wpSample}</Code>

          <p className="mt-4 font-semibold">ج) Node.js (Express)</p>
          <Code>{nodeSample}</Code>
        </Section>

        {/* تست */}
        <Section icon={<CheckCheck className="h-4 w-4" aria-hidden />} title="تست سریع با curl">
          <p className="text-[12.5px] text-muted-foreground">
            قبل از وصل کردن نیوزروم، endpoint خودتان را از ترمینال تست کنید تا مطمئن شوید پاسخ درست می‌دهد:
          </p>
          <Code>{curlTest}</Code>
        </Section>

        {/* امنیت */}
        <Section icon={<ShieldCheck className="h-4 w-4" aria-hidden />} title="امنیت و نکات مهم">
          <ul className="space-y-2">
            <li className="flex gap-2"><KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> توکن حداقل ۳۲ کاراکتر تصادفی باشد و روی HTTPS نگه داشته شود؛ اگر سایت HTTPS ندارد حداقل توکن را الزامی کنید.</li>
            <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> گیرنده باید حداکثر تا چند ثانیه پاسخ بدهد (نیوزروم ۲۰ ثانیه منتظر می‌ماند) — پردازش سنگین را بعد از پاسخ انجام دهید.</li>
            <li className="flex gap-2"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> هر پاسخ غیر 2xx یا قطع اتصال = «خطای ارسال به سایت» در نیوزروم؛ ادمین می‌تواند از صفحه ویرایش همان خبر دوباره «ایجاد پست» بزند (ارسال مجدد).</li>
            <li className="flex gap-2"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> همیشه <Endpoint>meta.newsroom_id</Endpoint> را ذخیره و چک کنید تا ارسال مجدد، پست تکراری نسازد.</li>
            <li className="flex gap-2"><CheckCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden /> کاراکترها UTF-8 هستند (فارسی) — حتماً هدر <Endpoint>Content-Type: application/json; charset=utf-8</Endpoint> پاسخ و ذخیره‌سازی یونیکد را رعایت کنید.</li>
          </ul>
        </Section>
      </main>

      <footer className="mt-auto border-t bg-muted/40 py-4">
        <div className="mx-auto max-w-4xl px-4 text-center text-[11px] leading-5 text-muted-foreground">
          <p>نیوزروم پتروتایمز — این صفحه را می‌توانید مستقیم برای کارشناس سایت بفرستید: http://84.234.31.161/newsroom/integration</p>
          <p>همه زمان‌ها UTC است؛ نمایش در پنل به وقت تهران و تقویم شمسی است.</p>
        </div>
      </footer>
    </div>
  );
}
