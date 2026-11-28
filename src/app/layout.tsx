import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AuthBootstrap } from "@/components/auth/auth-bootstrap";
import { ServiceWorkerRegistration } from "@/components/app-shell/service-worker";
import splashScreens from "@/lib/splash-screens.json";
import "./globals.css";

/**
 * Écrans de démarrage iOS (images générées par `npm run icons`). iOS n'en
 * affiche un que si la media query correspond exactement à l'écran.
 */
const startupImage = splashScreens.flatMap(({ width, height, ratio }) =>
  (["light", "dark"] as const).map((theme) => ({
    url: `/splash/${width}x${height}@${ratio}x-${theme}.png`,
    media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait) and (prefers-color-scheme: ${theme})`,
  })),
);

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "ReelQueue",
    template: "%s · ReelQueue",
  },
  description:
    "Votre file d’attente pour les Reels Instagram et vidéos à regarder plus tard.",
  applicationName: "ReelQueue",
  appleWebApp: {
    capable: true,
    title: "ReelQueue",
    // Par défaut : iOS adapte l'heure au thème (noire en clair, blanche en
    // sombre) et, sur les versions récentes, fait passer l'app sous l'heure.
    // En mode cinéma, la couleur de thème passe au noir (useDarkChrome).
    statusBarStyle: "default",
    startupImage,
  },
  formatDetection: { telephone: false },
  // Next.js n'émet que « mobile-web-app-capable » ; iOS lit encore la balise
  // préfixée pour les écrans de démarrage.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f6" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0e11" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <body className="min-h-dvh">
        {/* Derrière l'heure et la batterie : voile flouté de la couleur du fond (blanc
            en clair, sombre en sombre), lisible quand l'en-tête se masque au
            défilement. Hauteur nulle hors zone sûre ; le mode cinéma le recouvre. */}
        <div
          aria-hidden
          data-status-veil
          className="pointer-events-none fixed inset-x-0 top-0 z-[45] h-[calc(env(safe-area-inset-top)*1.3)] bg-background/80 backdrop-blur-xl [mask-image:linear-gradient(to_bottom,black_70%,transparent)] dark:bg-background/75"
        />
        <AuthBootstrap />
        <ServiceWorkerRegistration />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
