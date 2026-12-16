import type { Metadata } from "next";
import { Geist, Geist_Mono, IBM_Plex_Sans_Arabic } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { appUrl } from "@/lib/app-url";
import { LOCALE_COOKIE } from "@/lib/i18n/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600"],
});

/**
 * Sets <html lang dir> from the saved language before first paint. The root
 * layout can't read cookies itself (it is part of the static shell under
 * Cache Components), and the server already renders text in that language.
 * Without a saved choice the browser language decides, like the server does.
 */
const LOCALE_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=(en|ar)/);var l=m?m[1]:((navigator.languages||[navigator.language]).map(function(x){return String(x).slice(0,2).toLowerCase()}).find(function(x){return x==="ar"||x==="en"})||"en");var d=document.documentElement;d.lang=l;d.dir=l==="ar"?"rtl":"ltr"}catch(e){}})()`;

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: "ClinicSaas", template: "%s · ClinicSaas" },
  openGraph: { siteName: "ClinicSaas", type: "website" },
  description: "Online appointment booking for clinics",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${plexArabic.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOCALE_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
