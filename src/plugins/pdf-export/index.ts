import type {LoadContext, Plugin} from '@docusaurus/types';
import type {LoadedContent} from '@docusaurus/plugin-content-docs';
import {PLUGIN_NAME, pdfPathFor, type PdfExportGlobalData} from './shared';
import {renderPdfs, type Course} from './render';

/**
 * Export des cours en PDF.
 *
 * Au `pnpm build`, chaque cours retenu est ouvert dans un Chromium sans fenêtre (Puppeteer)
 * et enregistré en PDF à côté de sa page (`…/booleens/` → `…/booleens.pdf`).
 * Le bouton « Télécharger en PDF » (src/components/PdfDownload) pointe vers ce fichier :
 * l'élève télécharge un vrai PDF, sans boîte d'impression.
 *
 * - Mise en page du PDF : `pdf.css` (dans ce dossier).
 * - Exclure une page : `pdf: false` dans son front matter, ou l'option `exclude`.
 * - Masquer un élément dans le PDF : attribut `data-pdf="masquer"`.
 * - Construire sans les PDF (plus rapide) : `PDF_EXPORT=false pnpm build`.
 * - En développement (`pnpm start`), aucun PDF n'est généré et le bouton n'apparaît pas.
 */
export type PdfExportOptions = {
  /** Versions des cours à exporter (`current` = année en cours). Par défaut : `['current']`. */
  versions?: string[];
  /** Pages à ne pas exporter, testées sur le permalink. */
  exclude?: RegExp[];
  /** Inclure les corrections (dépliées) dans le PDF. Par défaut : `true`. */
  corrections?: boolean;
  /** Nombre de PDF générés en même temps. Par défaut : 4. */
  concurrency?: number;
};

const DOCS_PLUGIN = 'docusaurus-plugin-content-docs';

export default function pdfExportPlugin(context: LoadContext, options: PdfExportOptions = {}): Plugin {
  const {versions = ['current'], exclude = [], corrections = true, concurrency = 4} = options;
  const enabled = process.env.NODE_ENV === 'production' && process.env.PDF_EXPORT !== 'false';
  let courses: Course[] = [];

  return {
    name: PLUGIN_NAME,

    // Choisit les cours à exporter et transmet la liste au site (le bouton n'apparaît que pour eux).
    async allContentLoaded({allContent, actions}) {
      const docs = allContent[DOCS_PLUGIN]?.default as LoadedContent | undefined;
      courses = !enabled || !docs
        ? []
        : docs.loadedVersions
            .filter((version) => versions.includes(version.versionName))
            .flatMap((version) => version.docs)
            .filter((doc) => !doc.unlisted && doc.frontMatter.pdf !== false)
            .filter((doc) => !exclude.some((pattern) => pattern.test(doc.permalink)))
            .map((doc) => ({title: doc.title, permalink: doc.permalink, pdfPath: pdfPathFor(doc.permalink)}));

      const data: PdfExportGlobalData = {pdfs: Object.fromEntries(courses.map((c) => [c.permalink, c.pdfPath]))};
      actions.setGlobalData(data);
    },

    // Une fois le site construit, génère les PDF dans le dossier `build/`.
    async postBuild({outDir}) {
      if (courses.length === 0) return;
      await renderPdfs({
        outDir,
        baseUrl: context.siteConfig.baseUrl,
        siteTitle: context.siteConfig.title,
        siteUrl: context.siteConfig.url,
        courses,
        corrections,
        concurrency,
      });
    },
  };
}
