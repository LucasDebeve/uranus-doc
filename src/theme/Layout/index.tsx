import React, {type ReactNode} from 'react';
import Layout from '@theme-original/Layout';
import type LayoutType from '@theme/Layout';
import type {WrapperProps} from '@docusaurus/types';
import SettingsDialog from '@site/src/components/A11y/SettingsDialog';
import SeasonalEffects from '@site/src/components/Seasons/SeasonalEffects';
import {ProjecteurToolbar} from '@site/src/components/Projecteur';

type Props = WrapperProps<typeof LayoutType> & {children?: ReactNode};

/** Ajoute à chaque page le panneau de réglages, les effets saisonniers et la barre du mode vidéoprojecteur. */
export default function LayoutWrapper(props: Props): ReactNode {
  return (
    <Layout {...props}>
      {props.children}
      <SettingsDialog />
      <SeasonalEffects />
      <ProjecteurToolbar />
    </Layout>
  );
}
