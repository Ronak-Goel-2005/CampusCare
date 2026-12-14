import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ToastProvider } from "@/components/ToastContext";

// Each page response needs its own nonce for Next.js scripts.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CampusCare — Student Self-Service Support Portal",
  description:
    "Find campus welfare and financial support, request help, and track your next steps.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
