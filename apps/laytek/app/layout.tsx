import Script from "next/script";
import { Playfair_Display, Space_Grotesk } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "@workspace/ui/globals.css";
import { LaytekFooter } from "@/components/laytek-footer";
import { LaytekNavbar } from "@/components/laytek-navbar";
import { LaytekStoreProvider } from "@/components/laytek-store-provider";

const headingFont = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-heading",
});

const bodyFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-body",
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isProduction = process.env.NODE_ENV === "production";
  const sanitizeEnv = (value: string | undefined) => value?.trim();

  const clerkPublishableKey = sanitizeEnv(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const clerkSignInUrl = sanitizeEnv(process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL) ?? "/sign-in";
  const clerkSignUpUrl = sanitizeEnv(process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL) ?? "/sign-up";
  const clerkSignInFallbackRedirectUrl =
    sanitizeEnv(process.env.NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL) ?? "/";
  const clerkSignUpFallbackRedirectUrl =
    sanitizeEnv(process.env.NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL) ?? "/";

  const widgetOrgId = sanitizeEnv(process.env.NEXT_PUBLIC_LAYTEK_WIDGET_ORG_ID);
  const widgetSourceFromEnv = sanitizeEnv(process.env.NEXT_PUBLIC_LAYTEK_WIDGET_SCRIPT_URL);
  const widgetAppUrlFromEnv = sanitizeEnv(process.env.NEXT_PUBLIC_LAYTEK_WIDGET_APP_URL);

  // In production, never allow localhost widget URLs to avoid broken embeds on real devices.
  const widgetSource =
    isProduction && (!widgetSourceFromEnv || widgetSourceFromEnv.includes("localhost"))
      ? "https://web-six-zeta-28.vercel.app/api/widget/embed"
      : (widgetSourceFromEnv ?? "http://localhost:3000/api/widget/embed");

  const widgetAppUrl =
    isProduction && (!widgetAppUrlFromEnv || widgetAppUrlFromEnv.includes("localhost"))
      ? "https://widget-murex-eight.vercel.app"
      : (widgetAppUrlFromEnv ?? "http://localhost:3001");

  return (
    <html lang="en">
      <body
        className={`${headingFont.variable} ${bodyFont.variable} bg-zinc-50 text-zinc-950 antialiased [font-family:var(--font-body)]`}
      >
        <ClerkProvider
          publishableKey={clerkPublishableKey}
          signInUrl={clerkSignInUrl}
          signUpUrl={clerkSignUpUrl}
          signInFallbackRedirectUrl={clerkSignInFallbackRedirectUrl}
          signUpFallbackRedirectUrl={clerkSignUpFallbackRedirectUrl}
        >
          <LaytekStoreProvider>
            <LaytekNavbar />
            {children}
            <LaytekFooter />
          </LaytekStoreProvider>
        </ClerkProvider>
        {widgetOrgId ? (
          <Script
            src={widgetSource}
            strategy="afterInteractive"
            data-organization-id={widgetOrgId}
            data-widget-url={widgetAppUrl}
            data-title="Laytek Support"
          />
        ) : null}
      </body>
    </html>
  );
}
