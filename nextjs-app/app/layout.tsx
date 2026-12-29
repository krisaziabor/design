import "./globals.css";
// import { Analytics } from "@vercel/analytics/react";

import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { THEME_BOOT_SCRIPT } from "@/app/lib/theme-boot";
import ThemeController from "@/app/components/shell/ThemeController";
import { draftMode, headers } from "next/headers";
import { VisualEditing, toPlainText } from "next-sanity";
import { VideoProcessingProvider } from '@/app/components/VideoProcessingProvider';

import DraftModeToast from "@/app/components/DraftModeToast";
import AgentationDev from "@/app/components/AgentationDev";
import ResearchDock from "@/app/components/research/ResearchDock";
import GoKeys from "@/app/components/shell/GoKeys";
import ReviewNotice from "@/app/components/review/ReviewNotice";
import DescribeNew from "@/app/components/looks/DescribeNew";
import { Suspense } from "react";
import { getSession } from "@/app/lib/auth/server";
import * as demo from "@/sanity/lib/demo";
import { sanityFetch } from "@/sanity/lib/live";
import { settingsQuery } from "@/sanity/lib/queries";
import { resolveOpenGraphImage } from "@/sanity/lib/utils";

// Die Grotesk, the interface face (Lector FSL, for content, is loaded in globals.css).
const grotesk = localFont({
  src: [
    { path: "../public/fonts/DieGrotesk-A-Regular.woff2", weight: "400" },
    { path: "../public/fonts/DieGrotesk-A-Bold.woff2", weight: "700" },
  ],
  variable: "--font-grotesk",
  preload: false,
});

const TITLE = "Kris’s design library";

/**
 * One title for every page, in the tab and wherever a link is pasted, so a link never says
 * what's behind it. The link's picture (app/opengraph-image.jpg) is the first nine designs of
 * the sign-in page, as they stood on 2026-12-29. The icon (app/favicon.ico, icon.png,
 * apple-icon.png) is a plain square in the dark theme's background until there's a logo.
 */
export async function generateMetadata(): Promise<Metadata> {
  // A link's picture needs a full address: the one the link itself was opened at.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const local = host?.startsWith("localhost");
  return {
    metadataBase: host ? new URL(`${local ? "http" : "https"}://${host}`) : undefined,
    title: TITLE,
    openGraph: { title: TITLE, type: "website" },
    twitter: { card: "summary_large_image" },
    // Private library: never index.
    robots: { index: false, follow: false, nocache: true },
  };
}

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f8f8" },
    { media: "(prefers-color-scheme: dark)", color: "#161617" },
  ],
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isEnabled: isDraftMode } = await draftMode();
  // The dock (research, ideas) is for the signed-in owner only: not on sign-in or share pages.
  const signedIn = Boolean(await getSession());

  return (
    <html lang="en" className={`${grotesk.variable} bg-off-white`} suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        </head>
        <body>
          {/* The <Toaster> component is responsible for rendering toast notifications used in /app/client-utils.ts and /app/components/DraftModeToast.tsx */}
          <ThemeController />
          {isDraftMode && (
            <>
              <DraftModeToast />
              {/*  Enable Visual Editing, only to be rendered when Draft Mode is enabled */}
              <VisualEditing />
            </>
          )}
          <VideoProcessingProvider>
            <main className="">{children}</main>
          </VideoProcessingProvider>
          {signedIn && (
            <Suspense fallback={null}>
              <ResearchDock />
              <GoKeys />
              <ReviewNotice />
              <DescribeNew />
            </Suspense>
          )}
          <SpeedInsights />
          <AgentationDev />
        </body>
    </html>
  );
}
