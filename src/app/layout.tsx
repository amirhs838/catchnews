import type { Metadata } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const vazir = Vazirmatn({
  variable: "--font-vazir",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "سامانه رصد اخبار | News Intelligence",
  description:
    "سامانه حرفه‌ای جست‌وجو و رصد اخبار فارسی و انگلیسی بر پایه موتور جست‌وجوی متن‌باز SearXNG — رصد لحظه‌ای ۱۹ رسانه منتخب",
  icons: {
    icon: "/favicon-news.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body
        className={`${vazir.variable} antialiased bg-background text-foreground font-[family-name:var(--font-vazir)]`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
