import React, {type CSSProperties, type ReactNode} from 'react';
import styles from './Highlight.module.css';

const COLORS = {
  yellow: 'var(--highlight-color-yellow)',
  orange: 'var(--highlight-color-orange)',
  red: 'var(--highlight-color-red)',
  green: 'var(--highlight-color-green)',
  blue: 'var(--highlight-color-blue)',
};

type Props = {
  children: ReactNode;
  /** Une couleur du thème (`yellow`, `orange`, `red`, `green`, `blue`) ou n'importe quelle couleur CSS. */
  color?: keyof typeof COLORS | (string & {});
};

/** Texte surligné au feutre : `<Highlight color="red">important</Highlight>`. */
export default function Highlight({children, color = 'yellow'}: Props): ReactNode {
  const value = COLORS[color as keyof typeof COLORS] ?? color;
  return (
    <span className={styles.highlight} style={{'--highlight-color': value} as CSSProperties}>
      {children}
    </span>
  );
}
