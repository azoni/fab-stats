import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Nunito, Cinzel } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { MobileTopHeader } from "@/components/layout/MobileTopHeader";
import { BucketSubNavRouter } from "@/components/layout/BucketSubNav";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LayoutShell } from "@/components/auth/LayoutShell";
import { GuestBanner } from "@/components/auth/GuestBanner";
import { SiteBanner } from "@/components/layout/SiteBanner";
import { ProfileBackgroundController } from "@/components/layout/ProfileBackgroundController";
import { ImageCdnFallback } from "@/components/layout/ImageCdnFallback";
import { SupportFab } from "@/components/support/SupportFab";
import { WhatsNewModal } from "@/components/layout/WhatsNewModal";
import { SonnerProvider } from "@/components/ui/sonner-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PageVisitTracker } from "@/components/PageVisitTracker";
import { EarlyTaps } from "@/components/layout/EarlyTaps";
import { ScrollProgress } from "@/components/ui/ScrollProgress";
import { AutoSyncRecompute } from "@/components/AutoSyncRecompute";
import { WalletReconcile } from "@/components/WalletReconcile";
import { AprilFoolsProvider, FoolsBanner } from "@/contexts/AprilFoolsContext";
import { FoolsScrambler } from "@/components/april-fools/FoolsScrambler";
import { websiteJsonLd, renderJsonLdScript } from "@/lib/kg/json-ld";
import { sharePicture } from "@/lib/share-picture";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
  // No list of weights, for the reason at Cinzel below
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  // No list of weights: for those, Google now and then sends addresses that
  // Next.js before 16.5 can't read ("queries have exactly one entry"), and the
  // build fails. The variable font has every weight.
  // Only the profile customize drawer heading uses it — no reason to preload
  // 26 KB at font priority on every page; the @font-face still loads on use.
  preload: false,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#c9a84c",
};

const SITE_URL = "https://www.fabstats.net";
const SITE_DESCRIPTION =
  "Track your Flesh and Blood TCG match history, win rates, hero matchups, opponent records, and event performance. Import from GEM in one click.";

export const metadata: Metadata = {
  title: {
    default: "FaB Stats - Flesh and Blood Match Tracker",
    template: "%s | FaB Stats",
  },
  description: SITE_DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: "/favicon.svg",
    apple: "/favicon.svg",
  },
  ...sharePicture("/og-preview.png", "FaB Stats - Track your Flesh and Blood match history"),
  keywords: [
    "Flesh and Blood",
    "FaB",
    "TCG",
    "match tracker",
    "win rate",
    "hero matchups",
    "opponent stats",
    "GEM",
    "tournament",
    "ProQuest",
    "Battle Hardened",
    "Road to Nationals",
    "Classic Constructed",
    "Blitz",
  ],
  robots: {
    index: true,
    follow: true,
  },
  // Every page is its own original. With the home page's address here, all of
  // them told search engines to list the home page instead.
  alternates: {
    canonical: "./",
  },
  manifest: "/manifest.json",
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* The browser only finds out where the data comes from when the page's code runs. It
            connects meanwhile, which saves three round trips. Data requests go without cookies and
            have connections of their own: without crossOrigin, this one would never be used. */}
        <link rel="preconnect" href="https://firestore.googleapis.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://dgmi4fxzalveh.cloudfront.net" />
        <link rel="dns-prefetch" href="https://tcgplayer-cdn.tcgplayer.com" />
        <link rel="dns-prefetch" href="https://lh3.googleusercontent.com" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('fab-theme');var m={arcana:'rosetta',ironheart:'rosetta',chromatic:'rosetta',grimoire:'rosetta'};if(m[t]){t=m[t];localStorage.setItem('fab-theme',t)}var ok={leyline:1,rosetta:1,daylight:1};if(!ok[t]){localStorage.removeItem('fab-theme');t='rosetta'}document.documentElement.setAttribute('data-theme',t)}catch(e){document.documentElement.setAttribute('data-theme','rosetta')}`,
          }}
        />
        {/* Whether somebody played on this device before, signed in or as a guest: the
            home page then starts with its loading view, not with the page for visitors.
            For guests the page also keeps room for their notice. Whoever was signed in needs
            two more connections, to have the sign-in checked. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=document,h=d.documentElement,g=localStorage.getItem('fab-stats-guest-mode')==='true',p=localStorage.getItem('fab_last_visit_date');if(g||p)h.setAttribute('data-known','');if(g)h.setAttribute('data-guest','');if(p)['securetoken','identitytoolkit'].forEach(function(n){var l=d.createElement('link');l.rel='preconnect';l.crossOrigin='anonymous';l.href='https://'+n+'.googleapis.com';d.head.appendChild(l)})}catch(e){}`,
          }}
        />
        {/* Remembers a button that is pressed before the page's code runs: EarlyTaps presses it
            again then. By the time a click arrives at the window, React has dealt with it if it
            could, and has left its mark on the button. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var w=window;function tap(e){var b=e.target.closest&&e.target.closest('button');if(!b||b.disabled||Object.keys(b).some(function(k){return k.indexOf('__reactProps')===0}))return;if(early.button)early.button.removeAttribute('data-tapped');early.button=b;b.setAttribute('data-tapped','')}var early=w.fabEarly={stop:function(){w.removeEventListener('click',tap)}};w.addEventListener('click',tap)})()`,
          }}
        />
        {/* What this site is: its name in search results, and its other accounts */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: renderJsonLdScript(websiteJsonLd()) }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${nunito.variable} ${cinzel.variable} antialiased`}
        suppressHydrationWarning
      >
        <ThemeProvider>
        <AuthProvider>
        <AprilFoolsProvider>
        <TooltipProvider>
          <ScrollProgress />
          <EarlyTaps />
          <p className="hidden">Impact-Site-Verification: 9c661e6e-9cd9-451b-acbf-247741498db4</p>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-fab-gold focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-fab-bg"
          >
            Skip to content
          </a>
          <div id="fab-bg-layer" aria-hidden="true" />
          <ProfileBackgroundController />
          <ImageCdnFallback />
          <Navbar />
          <MobileTopHeader />
          <main id="main-content" className="min-h-screen pt-[calc(3.5rem+env(safe-area-inset-top))] md:pt-0 md:pl-64 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8">
            <FoolsBanner />
            <FoolsScrambler />
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 transparent-cards">
              <SiteBanner />
              <GuestBanner />
              <BucketSubNavRouter />
              <LayoutShell>{children}</LayoutShell>
            </div>
          </main>
          <footer className="hidden md:block md:ml-64 text-center py-4 text-[11px] text-fab-dim space-y-1">
            <p className="text-fab-dim">
              Beta — Stats and data may be inaccurate. Always verify with official sources.
            </p>
            <p>
              Built by{" "}
              <a href="https://azoni.ai/" target="_blank" rel="noopener noreferrer" className="text-fab-gold/60 hover:text-fab-gold transition-colors">
                azoni
              </a>
              {" "}&middot;{" "}
              <a href="https://discord.gg/WPP5aqCUHY" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-fab-text transition-colors"><svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>Discord</a>
              {" "}&middot;{" "}
              <a href="https://x.com/FabStats" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-fab-text transition-colors"><svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>@FabStats</a>
              {" "}&middot;{" "}
              <a href="/docs" className="hover:text-fab-text transition-colors">Docs</a>
              {" "}&middot;{" "}
              <a href="/changelog" className="hover:text-fab-text transition-colors">Changelog</a>
              {" "}&middot;{" "}
              <a href="/support" className="text-fab-gold/60 hover:text-fab-gold transition-colors">Support</a>
              {" "}&middot;{" "}
              <a href="/terms" className="hover:text-fab-text transition-colors">Terms</a>
              {" "}&middot;{" "}
              <a href="/privacy" className="hover:text-fab-text transition-colors">Privacy</a>
            </p>
            <p>
              Flesh and Blood is a trademark of Legend Story Studios. &copy; Legend Story Studios. Not affiliated with or endorsed by LSS.
            </p>
          </footer>
          <SupportFab />
          <WhatsNewModal />
          <MobileTabBar />
          <PageVisitTracker />
          <AutoSyncRecompute />
          <WalletReconcile />
          <SonnerProvider />
        </TooltipProvider>
        </AprilFoolsProvider>
        </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
