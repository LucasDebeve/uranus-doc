import React, {type ReactNode} from 'react';
import Content from '@theme-original/DocItem/Content';
import type ContentType from '@theme/DocItem/Content';
import type {WrapperProps} from '@docusaurus/types';
import PdfDownload from '@site/src/components/PdfDownload';
import styles from './styles.module.css';

type Props = WrapperProps<typeof ContentType>;

/** Contenu des cours : celui de Docusaurus, précédé du bouton « Télécharger en PDF » (s'il existe un PDF). */
export default function ContentWrapper(props: Props): ReactNode {
  return (
    <>
      <div className={styles.actions}>
        <PdfDownload />
      </div>
      <Content {...props} />
    </>
  );
}
