import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";
import { AppProviders } from "@/components/AppProviders";

export const metadata: Metadata = {
  title: { default: "Ledgerly · Expense Tracker", template: "%s · Ledgerly" },
  description: "Track, filter and understand your personal spending.",
};

export const viewport: Viewport = {
  themeColor: "#4f46e5",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">
        <ToastProvider>
          <AppProviders>{children}</AppProviders>
        </ToastProvider>
      </body>
    </html>
  );
}
