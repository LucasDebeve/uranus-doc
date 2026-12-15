import React, {type ReactNode} from 'react';
import Content from '@theme-original/DocItem/Content';
import type ContentType from '@theme/DocItem/Content';
import type {WrapperProps} from '@docusaurus/types';
import PdfDownload from '@site/src/components/PdfDownload';
import {ProjecteurButton} from '@site/src/components/Projecteur';
import styles from './styles.module.css';

type Props = WrapperProps<typeof ContentType>;

/** Contenu des cours : celui de Docusaurus, précédé des boutons « Projeter » et « Télécharger en PDF » (s'il existe un PDF). */
export default function ContentWrapper(props: Props): ReactNode {
  return (
    <>
      <div className={styles.actions} data-pdf="masquer" data-projecteur="masquer">
        <ProjecteurButton />
        <PdfDownload />
      </div>
      <Content {...props} />
    </>
  );
}
