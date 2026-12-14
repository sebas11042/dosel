/// <reference types="vite/client" />
import thumbnail from "../assets/cruce-real-perezoso.jpg";

/**
 * Referencias públicas verificadas sobre puentes arbóreos reales en Costa Rica.
 * DOSEL no representa a estas organizaciones ni usa datos privados.
 */
export const REAL_CROSSING_MEDIA = {
  videoUrl: "https://www.youtube.com/watch?v=DkmIH5n22WM",
  videoTitle: "Wildlife Bridges Connect the Rainforest Canopy",
  videoOrganization: "Conservación Osa",
  videoActionLabel: "Ver un cruce real",
  videoSubtitle: "Video real · Conservación Osa (YouTube)",
  thumbnailSrc: thumbnail,
  thumbnailAlt: "Perezoso de tres dedos cruzando una carretera por un puente arbóreo de cuerda en Costa Rica",
  thumbnailSourceUrl: "https://commons.wikimedia.org/wiki/File:Sloth_crossing_wildlife_bridge.png",
  thumbnailAuthor: "Cfgf20 (The Sloth Conservation Foundation, Costa Rica)",
  thumbnailLicense: "CC BY-SA 4.0",
  thumbnailLicenseUrl: "https://creativecommons.org/licenses/by-sa/4.0"
} as const;
