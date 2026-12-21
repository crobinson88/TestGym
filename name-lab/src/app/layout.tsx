import type { Metadata } from "next";
import { Nav } from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Name Lab",
  description: "Company-name generator and clearance checker",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white font-sans text-ink">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-xl focus:bg-white focus:p-2">
          Skip to content
        </a>
        <Nav />
        <main id="main" className="px-4 pt-8 pb-32">
          {children}
        </main>
      </body>
    </html>
  );
}
