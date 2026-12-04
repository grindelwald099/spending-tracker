import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { ExpensesProvider } from "@/components/ExpensesProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { ExpenseDialogProvider } from "@/components/ExpenseDialogProvider";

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
          <ExpensesProvider>
            <ExpenseDialogProvider>
              <AppShell>{children}</AppShell>
            </ExpenseDialogProvider>
          </ExpensesProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
