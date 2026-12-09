import "./globals.css";
// import { Analytics } from "@vercel/analytics/react";

import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import localFont from "next/font/local";
import { SETTINGS_BOOT_SCRIPT } from "@/app/lib/library-settings-boot";
import { THEME_BOOT_SCRIPT } from "@/app/lib/theme-boot";
import ThemeController from "@/app/components/shell/ThemeController";
import { draftMode } from "next/headers";
import { VisualEditing, toPlainText } from "next-sanity";
import { VideoProcessingProvider } from '@/app/components/VideoProcessingProvider';

import DraftModeToast from "@/app/components/DraftModeToast";
import AgentationDev from "@/app/components/AgentationDev";
import ResearchDock from "@/app/components/research/ResearchDock";
import { Suspense } from "react";
import { getSession } from "@/app/lib/auth/server";
import * as demo from "@/sanity/lib/demo";
import { sanityFetch } from "@/sanity/lib/live";
import { settingsQuery } from "@/sanity/lib/queries";
import { resolveOpenGraphImage } from "@/sanity/lib/utils";

// The previous sans, kept as a switchable alternative to Lector (DialKit / ⌘K → Font).
const grotesk = localFont({
  src: [
    { path: "./fonts/DieGrotesk-A-Regular.woff2", weight: "400" },
    { path: "./fonts/DieGrotesk-A-Bold.woff2", weight: "700" },
  ],
  variable: "--font-grotesk",
  preload: false,
});

export const metadata: Metadata = {
  title: "Library",
  // Icons: app/favicon.ico, app/icon.png and app/apple-icon.png (from the portfolio).
  // Private library: never index, never unfurl.
  robots: { index: false, follow: false, nocache: true },
};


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
    <html lang="en" className={`${grotesk.variable} bg-off-white`} data-font="hybrid" suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: SETTINGS_BOOT_SCRIPT + ";" + THEME_BOOT_SCRIPT }} />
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
            </Suspense>
          )}
          <SpeedInsights />
          <AgentationDev />
        </body>
    </html>
  );
}
