/**
 * Génère les icônes de l'application à partir d'un seul dessin vectoriel
 * (le pictogramme tmrw : des Reels en éventail avec un bouton lecture).
 *
 *   npm run icons
 *
 * Fichiers produits :
 *   src/app/icon.svg              favicon vectoriel (onglets récents)
 *   src/app/favicon.ico           favicon de secours (16, 32, 48 px)
 *   src/app/apple-icon.png        écran d'accueil iPhone (180 px, plein cadre)
 *   public/icons/icon-192.png     manifest, usage « any » (coins arrondis)
 *   public/icons/icon-512.png     manifest, usage « any »
 *   public/icons/icon-maskable-512.png  manifest, usage « maskable » (Android)
 *   public/splash/*.png           écrans de démarrage iOS, clair et sombre
 *                                 (un par taille d'écran de src/lib/splash-screens.json)
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import opentype from "opentype.js";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// DA noir et blanc : tuile noire, cartes blanches, bouton lecture noir.
const INK = "#0a0a0a";
const PAPER = "#ffffff";
/** Rappel de l'ancienne constante, pour l'ombre des écrans de démarrage et le fond opaque. */
const BRAND_DARK = INK;

/**
 * Dessin sur une grille de 1024 : des Reels en éventail (la file), la carte
 * de devant porte le bouton lecture. Noir et blanc, minimaliste.
 * Le composant LogoMark (src/components/app-shell/logo.tsx) reprend ce dessin.
 * @param {{ radius: number, scale: number, id?: string, invert?: boolean }} options
 *   radius : arrondi du fond (0 = plein cadre, l'OS applique son propre masque)
 *   scale  : taille du pictogramme (1 = environ 62 % de la largeur)
 *   id     : préfixe des identifiants (unique si le dessin est imbriqué)
 *   invert : tuile blanche et cartes noires (écran de démarrage sombre)
 */
function iconBody({ radius, scale, id = "rq", invert = false }) {
  const ref = (name) => `${id}-${name}`;
  const tile = invert ? PAPER : INK;
  const card = invert ? INK : PAPER;
  // Léger relief de la tuile, et reflet du bord quand on dessine les coins arrondis.
  const rim =
    radius > 0
      ? `<rect x="4" y="4" width="1016" height="1016" rx="${radius - 4}" fill="none" stroke="${card}" stroke-opacity="${invert ? 0.08 : 0.14}" stroke-width="8"/>`
      : "";
  return `<defs>
    <linearGradient id="${ref("bg")}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${invert ? "#ffffff" : "#1f1f1f"}"/>
      <stop offset="1" stop-color="${invert ? "#ececec" : tile}"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" rx="${radius}" fill="url(#${ref("bg")})"/>
  ${rim}
  <g transform="translate(512 512) scale(${0.9 * scale}) translate(-512 -520)">
    <rect x="316" y="196" width="392" height="572" rx="106" fill="${card}" fill-opacity="0.22" transform="rotate(-13 512 900)"/>
    <rect x="316" y="196" width="392" height="572" rx="106" fill="${card}" fill-opacity="0.48" transform="rotate(10 512 900)"/>
    <rect x="296" y="226" width="432" height="612" rx="114" fill="${card}"/>
    <path d="M468 452 L468 612 L607 532 Z" fill="${tile}" stroke="${tile}" stroke-width="48" stroke-linejoin="round"/>
  </g>`;
}

function iconSvg(options) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  ${iconBody(options)}
</svg>
`;
}

const VARIANTS = {
  // Coins arrondis et fond transparent : rendu soigné là où l'OS ne masque pas.
  rounded: iconSvg({ radius: 228, scale: 1 }),
  // Plein cadre : iOS et Android appliquent leur propre forme.
  fullBleed: iconSvg({ radius: 0, scale: 1 }),
  // Android « maskable » : pictogramme dans le cercle de sécurité (80 % du côté).
  maskable: iconSvg({ radius: 0, scale: 0.8 }),
  // Favicon : pictogramme un peu plus grand pour rester lisible en 16 px.
  favicon: iconSvg({ radius: 224, scale: 1.12 }),
};

/** @param {{ opaque?: boolean }} [options] opaque : sans canal alpha (exigé par iOS). */
async function png(svg, size, { opaque = false } = {}) {
  let image = sharp(Buffer.from(svg), { density: 384 }).resize(size, size);
  if (opaque) image = image.flatten({ background: BRAND_DARK }).removeAlpha();
  return image.png({ compressionLevel: 9 }).toBuffer();
}

/** Conteneur ICO avec des images PNG (format accepté par tous les navigateurs actuels). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + 16 * images.length;
  for (const { size, data } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += data.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

async function write(relativePath, data) {
  const target = join(root, relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  console.log(`✓ ${relativePath}`);
}

await write("src/app/icon.svg", VARIANTS.favicon);
await write(
  "src/app/favicon.ico",
  ico(
    await Promise.all(
      [16, 32, 48].map(async (size) => ({ size, data: await png(VARIANTS.favicon, size) })),
    ),
  ),
);
// iOS refuse la transparence sur l'écran d'accueil : fond plein.
await write("src/app/apple-icon.png", await png(VARIANTS.fullBleed, 180, { opaque: true }));
await write("public/icons/icon-192.png", await png(VARIANTS.rounded, 192));
await write("public/icons/icon-512.png", await png(VARIANTS.rounded, 512));
await write(
  "public/icons/icon-maskable-512.png",
  await png(VARIANTS.maskable, 512, { opaque: true }),
);

// --- Écrans de démarrage iOS ------------------------------------------------
// iOS n'affiche un écran de démarrage que si une image correspond exactement à
// l'écran (taille, densité, orientation) : une image par modèle d'iPhone, en
// clair et en sombre. Même fond et mêmes halos que l'application (globals.css).

const SPLASH_THEMES = {
  light: {
    background: "#ffffff",
    // [couleur, opacité] : --ambient-a/b/c
    text: "#0a0a0a",
    muted: "#6e6e6e",
    halos: [],
    shadow: [INK, 0.18],
  },
  dark: {
    background: "#000000",
    text: "#fafafa",
    muted: "#a3a3a3",
    halos: [],
    shadow: [PAPER, 0.12], // léger halo clair plutôt qu'une ombre
  },
};

/** Taille de l'icône sur l'écran de démarrage, en points (comme une app native). */
const SPLASH_ICON_PT = 112;
const SPLASH_NAME = "tmrw.";
const SPLASH_BASELINE = "Good things can wait";

/** Geist (police de l'app, licence OFL : scripts/fonts/OFL.txt), texte converti en tracés. */
async function loadFont(file) {
  const buffer = await readFile(join(root, "scripts/fonts", file));
  return opentype.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
}
const FONTS = { semibold: await loadFont("Geist-SemiBold.ttf"), regular: await loadFont("Geist-Regular.ttf") };

/** Texte centré horizontalement sur `centerX`, ligne de base à `baselineY` (tracé SVG). */
function textPath(font, text, size, centerX, baselineY) {
  const width = font.getAdvanceWidth(text, size, { kerning: true });
  return font.getPath(text, centerX - width / 2, baselineY, size, { kerning: true }).toPathData(2);
}

/**
 * @param {{ width: number, height: number, ratio: number }} screen  points CSS × densité
 * @param {keyof typeof SPLASH_THEMES} theme
 */
function splashSvg({ width, height, ratio }, theme) {
  const { background, halos, shadow, text, muted } = SPLASH_THEMES[theme];
  const W = width * ratio;
  const H = height * ratio;
  // Halos : radial-gradient(55% 38% at 8% 0%), (45% 32% at 100% 12%), (60% 40% at 50% 105%)
  const ellipses = [
    [0.08, 0, 0.55, 0.38],
    [1, 0.12, 0.45, 0.32],
    [0.5, 1.05, 0.6, 0.4],
  ];
  const size = SPLASH_ICON_PT * ratio;
  const x = (W - size) / 2;
  // Icône un peu au-dessus du centre, nom et baseline dessous.
  const y = H * 0.42 - size / 2;
  const nameBaseline = y + size + 58 * ratio;
  const tagBaseline = nameBaseline + 32 * ratio;
  const radius = 228; // sur la grille de 1024, comme l'icône « rounded »
  const blur = 18 * ratio;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    ${halos
      .map(
        ([color, opacity], i) => `<radialGradient id="halo${i}">
      <stop offset="0" stop-color="${color}" stop-opacity="${opacity}"/>
      <stop offset="0.7" stop-color="${color}" stop-opacity="0"/>
    </radialGradient>`,
      )
      .join("\n    ")}
    <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="${blur}"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="${background}"/>
  ${ellipses.slice(0, halos.length)
    .map(
      ([cx, cy, rx, ry], i) =>
        `<ellipse cx="${cx * W}" cy="${cy * H}" rx="${rx * W}" ry="${ry * H}" fill="url(#halo${i})"/>`,
    )
    .join("\n  ")}
  <rect x="${x + size * 0.08}" y="${y + size * 0.14}" width="${size * 0.84}" height="${size * 0.84}"
    rx="${(radius / 1024) * size}" fill="${shadow[0]}" fill-opacity="${shadow[1]}" filter="url(#soft)"/>
  <g transform="translate(${x} ${y}) scale(${size / 1024})">
    ${iconBody({ radius, scale: 1, id: "icon", invert: theme === "dark" })}
  </g>
  <path d="${textPath(FONTS.semibold, SPLASH_NAME, 40 * ratio, W / 2, nameBaseline)}" fill="${text}"/>
  <path d="${textPath(FONTS.regular, SPLASH_BASELINE, 17 * ratio, W / 2, tagBaseline)}" fill="${muted}"/>
</svg>
`;
}

const screens = JSON.parse(
  await readFile(join(root, "src/lib/splash-screens.json"), "utf8"),
);
for (const screen of screens) {
  for (const theme of /** @type {const} */ (["light", "dark"])) {
    const data = await sharp(Buffer.from(splashSvg(screen, theme)))
      .flatten({ background: SPLASH_THEMES[theme].background })
      .removeAlpha()
      .png({ compressionLevel: 9 })
      .toBuffer();
    await write(
      `public/splash/${screen.width}x${screen.height}@${screen.ratio}x-${theme}.png`,
      data,
    );
  }
}
