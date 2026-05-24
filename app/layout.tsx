import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "BrandLens",
  description: "Brand positioning analysis powered by an embedded agent.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} antialiased min-h-dvh bg-background text-foreground`}>
        <div className="flex h-dvh">
          <aside className="w-[240px] shrink-0 border-r border-border bg-sidebar text-sidebar-foreground">
            <Sidebar />
          </aside>
          <main className="flex-1 min-w-0 overflow-hidden">{children}</main>
        </div>
      </body>
    </html>
  );
}
