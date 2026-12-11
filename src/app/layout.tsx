import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: {
    default: "Cadence — AI social publishing with a human in the loop",
    template: "%s · Cadence",
  },
  description:
    "Generate on-brand social content with AI, route it through approval, and publish to Facebook and Instagram with scheduled jobs, retries and idempotency.",
  applicationName: "Cadence",
  authors: [{ name: "Cadence" }],
  keywords: ["AI social media", "content approval", "scheduled publishing", "BullMQ", "Next.js"],
};

export const viewport: Viewport = {
  themeColor: "#07080d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen">
        <div className="ambient" aria-hidden />
        <div className="ambient-grid" aria-hidden />
        <ToastProvider>
          <div className="relative z-10">{children}</div>
        </ToastProvider>
      </body>
    </html>
  );
}
