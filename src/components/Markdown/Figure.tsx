import React, {type ReactNode} from 'react';
import styles from './Figure.module.css';

type Props = {
  src: string;
  /** Description de l'image pour les lecteurs d'écran. Par défaut : la légende. */
  alt?: string;
  legende: ReactNode;
  /** Largeur maximale : un nombre de pixels (`400`) ou une valeur CSS (`'60%'`). */
  largeur?: number | string;
};

/** Image centrée et légendée : `<Figure src={...} legende="Un boulier" largeur={400} />`. */
export default function Figure({src, alt, legende, largeur = '100%'}: Props): ReactNode {
  return (
    <figure className={styles.figure}>
      <img
        className={styles.image}
        src={src}
        alt={alt ?? (typeof legende === 'string' ? legende : '')}
        style={{width: largeur}}
        loading="lazy"
      />
      <figcaption className={styles.legende}>{legende}</figcaption>
    </figure>
  );
}
