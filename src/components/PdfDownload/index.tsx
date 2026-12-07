import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {usePluginData} from '@docusaurus/useGlobalData';
import {useDoc} from '@docusaurus/plugin-content-docs/client';
import {PLUGIN_NAME, type PdfExportGlobalData} from '@site/src/plugins/pdf-export/shared';
import styles from './styles.module.css';

/** Adresse du PDF du cours affiché, ou `undefined` s'il n'en a pas (page exclue, ou `pnpm start`). */
export function useCoursePdf(): string | undefined {
  const {metadata} = useDoc();
  const data = usePluginData(PLUGIN_NAME) as PdfExportGlobalData | undefined;
  return data?.pdfs[metadata.permalink];
}

/** Bouton « Télécharger en PDF » du cours affiché. N'affiche rien si le cours n'a pas de PDF. */
export default function PdfDownload({label = 'Télécharger en PDF', className}: {label?: string; className?: string}): ReactNode {
  const {metadata} = useDoc();
  const pdf = useCoursePdf();
  if (!pdf) return null;

  return (
    <a className={clsx(styles.button, className)} href={pdf} download={`${metadata.title}.pdf`} data-pdf="masquer">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          d="M12 3v12m0 0-5-5m5 5 5-5M5 21h14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {label}
    </a>
  );
}
