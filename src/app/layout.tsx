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
    // Translucide : l'app (et l'affiche du mode cinéma) passe sous l'heure,
    // comme Instagram. Le texte de la barre d'état est alors toujours blanc :
    // en thème clair, un bandeau aux couleurs de la marque le rend lisible.
    statusBarStyle: "black-translucent",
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
        {/* Derrière l'heure et la batterie (toujours blanches) : bandeau aux couleurs
            de la marque en thème clair, voile flouté en sombre (lisible quand l'en-tête
            se masque au défilement). Hauteur nulle hors app installée (Safari) et en
            paysage ; le mode cinéma le recouvre. */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-x-0 top-0 z-[45] h-[env(safe-area-inset-top)] bg-[linear-gradient(100deg,#9e6de7,#7847d0_55%,#6443cc)] dark:h-[calc(env(safe-area-inset-top)*1.3)] dark:bg-background/75 dark:bg-none dark:backdrop-blur-xl dark:[mask-image:linear-gradient(to_bottom,black_70%,transparent)]"
        />
        <AuthBootstrap />
        <ServiceWorkerRegistration />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
