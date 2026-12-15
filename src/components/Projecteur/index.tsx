import React, {type ReactNode} from 'react';
import clsx from 'clsx';
import {useProjecteur} from './ProjecteurProvider';
import styles from './styles.module.css';

function Icon({d, size = 18}: {d: string; size?: number}) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ICON_PROJECTEUR = 'M3 4h18v12H3zM12 16v4M8 20h8';
const ICON_ENTRER_PLEIN_ECRAN = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
const ICON_SORTIR_PLEIN_ECRAN = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5';
const ICON_FERMER = 'M6 6l12 12M18 6L6 18';

/** Bouton « Projeter » affiché en haut des cours (à côté de « Télécharger en PDF »). */
export function ProjecteurButton({className}: {className?: string}): ReactNode {
  const {active, enter} = useProjecteur();
  if (active) return null;
  return (
    <button
      type="button"
      className={clsx(styles.button, className)}
      onClick={enter}
      title="Afficher le cours en grand pour le vidéoprojecteur (Échap pour quitter)">
      <Icon d={ICON_PROJECTEUR} />
      Projeter
    </button>
  );
}

/** Barre flottante visible pendant la projection : taille du texte, plein écran, sortie. */
export function ProjecteurToolbar(): ReactNode {
  const {active, scale, zoomIn, zoomOut, canZoomIn, canZoomOut, fullscreen, toggleFullscreen, exit} = useProjecteur();
  if (!active) return null;

  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Mode vidéoprojecteur">
      <button type="button" className={styles.tool} onClick={zoomOut} disabled={!canZoomOut} aria-label="Réduire le texte">
        <span aria-hidden="true">A−</span>
      </button>
      <span className={styles.scale} aria-live="polite">
        {Math.round(scale * 100)} %
      </span>
      <button type="button" className={styles.tool} onClick={zoomIn} disabled={!canZoomIn} aria-label="Agrandir le texte">
        <span aria-hidden="true">A+</span>
      </button>
      <span className={styles.separator} aria-hidden="true" />
      <button
        type="button"
        className={styles.tool}
        onClick={toggleFullscreen}
        aria-label={fullscreen ? 'Quitter le plein écran' : 'Plein écran'}
        title={fullscreen ? 'Quitter le plein écran' : 'Plein écran'}>
        <Icon d={fullscreen ? ICON_SORTIR_PLEIN_ECRAN : ICON_ENTRER_PLEIN_ECRAN} />
      </button>
      <button type="button" className={clsx(styles.tool, styles.exit)} onClick={exit} title="Quitter le mode vidéoprojecteur (Échap)">
        <Icon d={ICON_FERMER} />
        <span>Quitter</span>
      </button>
    </div>
  );
}
