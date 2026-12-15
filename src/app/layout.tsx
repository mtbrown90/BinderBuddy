import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import NavBar from "@/components/NavBar";
import { SITE_URL } from "@/lib/siteUrl";
import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/admin";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const title = "BinderBuddy: Pokémon card collection tracker and binder planner";
const description =
  "Track your Pokémon TCG collection, see what's missing from every set, and plan binder pages, including Michi method layouts. Free to start.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  // What shows when the site's link is shared.
  openGraph: { title, description, siteName: "BinderBuddy", type: "website", images: ["/logo-512.png"] },
  twitter: { card: "summary", title, description, images: ["/logo-512.png"] },
  // iPhones read these, not the manifest, when added to the home screen.
  appleWebApp: { capable: true, title: "BinderBuddy", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f1019",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAdmin = user ? await isCurrentUserAdmin() : false;

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-ink">
        {user && <NavBar isAdmin={isAdmin} />}
        <main className="flex-1 w-full max-w-3xl mx-auto px-4 pb-24 pt-4 md:pb-10">
          {children}
        </main>
      </body>
    </html>
  );
}
