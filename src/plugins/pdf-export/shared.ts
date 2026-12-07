/**
 * Ce qui est partagé entre le plugin (Node, au build) et le bouton de téléchargement (navigateur).
 * Ne rien importer de Node ici : ce fichier est aussi chargé dans le site.
 */

export const PLUGIN_NAME = 'uranus-pdf-export';

/** Données transmises au site : pour chaque cours exporté, l'adresse de son PDF. */
export type PdfExportGlobalData = {
  /** permalink du cours (`/docs/2025-2026/…/booleens/`) → adresse du PDF (`/docs/2025-2026/…/booleens.pdf`). */
  pdfs: Record<string, string>;
};

/** Le PDF est rangé à côté du dossier de la page : `/…/booleens/` → `/…/booleens.pdf`. */
export function pdfPathFor(permalink: string): string {
  return `${permalink.replace(/\/+$/, '')}.pdf`;
}
