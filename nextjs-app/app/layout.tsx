import "./globals.css";
import localFont from "next/font/local";
// import { Analytics } from "@vercel/analytics/react";

import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { draftMode } from "next/headers";
import { VisualEditing, toPlainText } from "next-sanity";
import { Toaster } from "sonner";
import { VideoProcessingProvider } from '@/app/components/VideoProcessingProvider';

import DraftModeToast from "@/app/components/DraftModeToast";
import AgentationDev from "@/app/components/AgentationDev";
import * as demo from "@/sanity/lib/demo";
import { sanityFetch } from "@/sanity/lib/live";
import { settingsQuery } from "@/sanity/lib/queries";
import { resolveOpenGraphImage } from "@/sanity/lib/utils";

const diegrotesk = localFont({
  src: "./fonts/DieGrotesk-A-Regular.woff2",
  variable: "--font-diegrotesk",
  weight: "400",
});

const diegroteskbold = localFont({
  src: "./fonts/DieGrotesk-A-Bold.woff2",
  variable: "--font-diegroteskbold",
  weight: "700",
});


export const metadata: Metadata = {
  title: "Library",
  icons: "icon.ico",
  // Private library: never index, never unfurl.
  robots: { index: false, follow: false, nocache: true },
};


export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isEnabled: isDraftMode } = await draftMode();

  return (
    <html lang="en" className={`${diegrotesk.variable} ${diegroteskbold.variable} bg-off-white text-black dark:bg-off-black dark:text-white`}>
        <body>
          {/* The <Toaster> component is responsible for rendering toast notifications used in /app/client-utils.ts and /app/components/DraftModeToast.tsx */}
          <Toaster />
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
          <SpeedInsights />
          <AgentationDev />
        </body>
    </html>
  );
}
