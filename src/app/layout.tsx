import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { Analytics } from "@vercel/analytics/next";
import { readSession } from "@/lib/auth";
import "@fontsource/doto/latin-900.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "./globals.css";

// The name Google shows above search results (with the WebSite data on the home page).
const siteName = "Electronics Club IITG";
const description =
  "Explore the Electronics Club at IIT Guwahati. Discover embedded systems events, student projects and the team behind the work.";
// Site icons come from app/icon.png and app/apple-icon.png (square, light background, Google-friendly sizes).
export const metadata: Metadata = {
  metadataBase: process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL) : undefined,
  applicationName: siteName,
  title: {
    default: "Electronics Club · IIT Guwahati",
    template: "%s · Electronics Club",
  },
  description,
  openGraph: {
    type: "website",
    siteName,
    // No og:title here so inner pages aren't all shared as the home page; crawlers fall back to <title>.
    locale: "en_IN",
    images: [{ url: "/art/club-logo.png", width: 333, height: 333, alt: "Electronics Club logo" }],
  },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  const hasCookie = jar
    .getAll()
    .some((c) => c.name.endsWith("better-auth.session_token"));
  const session = hasCookie ? await readSession() : null;
  return (
    // data-scroll-behavior: smooth scrolling (globals.css) stays within a page, but Next.js
    // turns it off while switching pages so a new page opens at the top or its #anchor at once.
    <html lang="en" data-scroll-behavior="smooth">
      <body id="top">
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Navigation signedIn={!!session} />
        <main id="main">{children}</main>
        <Footer />
        {/* Vercel Web Analytics: page views and visitors, no cookies. Its script only exists on
            Vercel, so it is left out of self-hosted (Docker) deployments to avoid a 404. */}
        {process.env.VERCEL && <Analytics />}
      </body>
    </html>
  );
}
