import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { LearningProvider } from "@/lib/learning";
import "./globals.css";
import "./studio.css";
import "./midnight.css";
import { AuthProvider } from "@/lib/auth-context";
import { ResumeProvider } from "@/lib/resume-context";
import CommandPalette from "@/components/CommandPalette";
import LiveRegion from "@/components/LiveRegion";
import Nav from "@/components/Nav";
import ServiceWorker from "@/components/ServiceWorker";

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter",
});
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://reflect-ai-inside-your-interview-br.vercel.app";

const DESCRIPTION =
  "An adaptive AI mock interview built from your own resume: HR warm-up, technical questions drawn from your projects, and a stress round if your scores dip. Every answer scored, with specific feedback.";

export const metadata: Metadata = {
  // metadataBase is what lets Next resolve the generated opengraph-image to an
  // absolute URL. Without it the card silently ships a relative path, which
  // every scraper ignores -- so the link previews as a bare URL.
  metadataBase: new URL(SITE_URL),
  title: "ReflectAI — Inside Your Interview Brain",
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "ReflectAI",
    url: SITE_URL,
    title: "ReflectAI — Inside Your Interview Brain",
    description: DESCRIPTION,
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "ReflectAI",
    // "default" keeps the iOS status bar legible against the light ground;
    // "black-translucent" would put dark text on the paper background.
    statusBarStyle: "default",
  },
  twitter: {
    card: "summary_large_image",
    title: "ReflectAI — Inside Your Interview Brain",
    description: DESCRIPTION,
  },
};

// themeColor lives on `viewport`, not `metadata` -- Next warns and drops it
// if it is put on the latter. This is what paints the Android status bar and
// the browser chrome once the app is installed.
export const viewport: Viewport = {
  themeColor: "#080b16",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${inter.variable} h-full antialiased`}
    >
      <head>
        {/* Resolve an explicit light preference before the first paint. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('reflectinterview_theme');" +
              "if(t==='light')document.documentElement.setAttribute('data-theme','light');}catch(e){}",
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <ServiceWorker />
        <AuthProvider>
          <LearningProvider>
            <ResumeProvider>
              <a href="#main" className="ri-skip-link">
                Skip to content
              </a>
              <Nav />
              <CommandPalette />
              <LiveRegion />
              <main id="main" tabIndex={-1}>
                {children}
              </main>
            </ResumeProvider>
          </LearningProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
