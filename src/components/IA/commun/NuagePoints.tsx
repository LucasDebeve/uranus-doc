import React, {useId, type ReactNode} from 'react';
import clsx from 'clsx';
import type {Bornes, Classifieur, Exemple, Point} from './classification';
import {libelle, type JeuDeDonnees} from './donnees';
import styles from './ia.module.css';

/** Repère du graphique : passage des valeurs aux coordonnées de l'image SVG. */
export type Echelle = {
  x: (valeur: number) => number;
  y: (valeur: number) => number;
  /** Points (en valeurs) → attribut `points` d'un polygone SVG. */
  polygone: (points: readonly Point[]) => string;
  bornes: Bornes;
};

type Props = {
  jeu: JeuDeDonnees;
  /** Exemples affichés. */
  exemples: readonly Exemple[];
  /** Classifieur : les exemples mal classés sont entourés. */
  classer: Classifieur;
  /** Zones et frontières dessinées sous les points (neurone, arbre). */
  fond?: (echelle: Echelle) => ReactNode;
  /** Groupe mis en évidence : les autres exemples sont estompés. */
  groupe?: string | null;
  /** Description du graphique pour les lecteurs d'écran (en plus du tableau des exemples). */
  description: string;
};

const LARGEUR = 560;
const HAUTEUR = 360;
const MARGE = {gauche: 68, droite: 14, haut: 12, bas: 62};

const NOMBRE = new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 2});

/** Graduations « rondes » (pas de 1, 2 ou 5 × 10ⁿ) entre deux valeurs. */
function graduations(min: number, max: number, cible = 6): number[] {
  const brut = (max - min) / cible;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 5, 10].map((m) => m * puissance).find((p) => p >= brut) ?? brut;
  const valeurs: number[] = [];
  for (let v = Math.ceil(min / pas) * pas; v <= max + 1e-9; v += pas) valeurs.push(Number(v.toFixed(10)));
  return valeurs;
}

/** Nuage de points des exemples, avec les zones de décision du classifieur en fond. */
export default function NuagePoints({jeu, exemples, classer, fond, groupe = null, description}: Props): ReactNode {
  const descriptionId = useId();
  const [cx, cy] = jeu.caracteristiques;
  const bornes: Bornes = [
    [cx.min, cx.max],
    [cy.min, cy.max],
  ];
  const x = (v: number) => MARGE.gauche + ((v - cx.min) / (cx.max - cx.min)) * (LARGEUR - MARGE.gauche - MARGE.droite);
  const y = (v: number) => HAUTEUR - MARGE.bas - ((v - cy.min) / (cy.max - cy.min)) * (HAUTEUR - MARGE.haut - MARGE.bas);
  const echelle: Echelle = {x, y, bornes, polygone: (points) => points.map(([px, py]) => `${x(px)},${y(py)}`).join(' ')};
  const clipId = `${descriptionId}-zone`.replace(/:/g, '');

  return (
    <figure className={styles.nuage}>
      <svg
        viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`}
        className={styles.nuageSvg}
        role="img"
        aria-labelledby={descriptionId}>
        <defs>
          <clipPath id={clipId}>
            <rect
              x={MARGE.gauche}
              y={MARGE.haut}
              width={LARGEUR - MARGE.gauche - MARGE.droite}
              height={HAUTEUR - MARGE.haut - MARGE.bas}
            />
          </clipPath>
        </defs>

        <g clipPath={`url(#${clipId})`}>{fond?.(echelle)}</g>

        {/* Axes et graduations */}
        <g className={styles.axe}>
          {graduations(cx.min, cx.max).map((v) => (
            <g key={`x${v}`}>
              <line x1={x(v)} x2={x(v)} y1={MARGE.haut} y2={HAUTEUR - MARGE.bas} className={styles.grille} />
              <text x={x(v)} y={HAUTEUR - MARGE.bas + 20} textAnchor="middle">
                {NOMBRE.format(v)}
              </text>
            </g>
          ))}
          {graduations(cy.min, cy.max).map((v) => (
            <g key={`y${v}`}>
              <line x1={MARGE.gauche} x2={LARGEUR - MARGE.droite} y1={y(v)} y2={y(v)} className={styles.grille} />
              <text x={MARGE.gauche - 8} y={y(v) + 5} textAnchor="end">
                {NOMBRE.format(v)}
              </text>
            </g>
          ))}
          <rect
            x={MARGE.gauche}
            y={MARGE.haut}
            width={LARGEUR - MARGE.gauche - MARGE.droite}
            height={HAUTEUR - MARGE.haut - MARGE.bas}
            className={styles.cadre}
          />
          <text x={(LARGEUR + MARGE.gauche) / 2} y={HAUTEUR - 6} textAnchor="middle" className={styles.titreAxe}>
            {libelle(cx)}
          </text>
          <text
            transform={`translate(18 ${(HAUTEUR - MARGE.bas + MARGE.haut) / 2}) rotate(-90)`}
            textAnchor="middle"
            className={styles.titreAxe}>
            {libelle(cy)}
          </text>
        </g>

        {/* Exemples : rond pour la classe positive, carré pour l'autre ; entourés s'ils sont mal classés. */}
        {exemples.map((exemple, index) => {
          const px = x(exemple.valeurs[0]);
          const py = y(exemple.valeurs[1]);
          const erreur = classer(exemple.valeurs) !== exemple.positif;
          const estompe = groupe !== null && exemple.groupe !== groupe;
          return (
            <g key={index} className={clsx(estompe && styles.estompe)}>
              {exemple.positif ? (
                <circle cx={px} cy={py} r={5.5} className={styles.pointPositif} />
              ) : (
                <rect x={px - 5} y={py - 5} width={10} height={10} className={styles.pointNegatif} />
              )}
              {erreur && <circle cx={px} cy={py} r={10} className={styles.erreur} />}
            </g>
          );
        })}
      </svg>
      <figcaption className={styles.legende}>
        <span id={descriptionId} className={styles.visuallyHidden}>
          {description}
        </span>
        <span className={styles.legendeItem}>
          <svg viewBox="0 0 14 14" aria-hidden="true">
            <circle cx={7} cy={7} r={5} className={styles.pointPositif} />
          </svg>
          {jeu.classes.positif}
        </span>
        <span className={styles.legendeItem}>
          <svg viewBox="0 0 14 14" aria-hidden="true">
            <rect x={2.5} y={2.5} width={9} height={9} className={styles.pointNegatif} />
          </svg>
          {jeu.classes.negatif}
        </span>
        <span className={styles.legendeItem}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx={12} cy={12} r={9} className={styles.erreur} />
          </svg>
          mal classé
        </span>
        <span className={styles.legendeItem}>
          <span className={clsx(styles.zoneEchantillon, styles.zonePositifEchantillon)} aria-hidden="true" />
          zone prédite {jeu.classes.positif}
        </span>
      </figcaption>
    </figure>
  );
}

/** Tableau des exemples : la même information que le nuage de points, lisible par tous. */
export function TableauExemples({
  jeu,
  exemples,
  classer,
}: {
  jeu: JeuDeDonnees;
  exemples: readonly Exemple[];
  classer: Classifieur;
}): ReactNode {
  const avecGroupes = exemples.some((e) => e.groupe);
  return (
    <details className={styles.exemples}>
      <summary>Voir les exemples dans un tableau ({exemples.length})</summary>
      <div className={styles.tableauScroll} tabIndex={0} role="region" aria-label="Exemples">
        <table className={styles.listeExemples}>
          <thead>
            <tr>
              <th scope="col">{libelle(jeu.caracteristiques[0])}</th>
              <th scope="col">{libelle(jeu.caracteristiques[1])}</th>
              {avecGroupes && <th scope="col">Groupe</th>}
              <th scope="col">Réalité</th>
              <th scope="col">Prédiction</th>
            </tr>
          </thead>
          <tbody>
            {exemples.map((exemple, index) => {
              const predit = classer(exemple.valeurs);
              const juste = predit === exemple.positif;
              return (
                <tr key={index} className={clsx(!juste && styles.ligneErreur)}>
                  <td>{NOMBRE.format(exemple.valeurs[0])}</td>
                  <td>{NOMBRE.format(exemple.valeurs[1])}</td>
                  {avecGroupes && <td>{exemple.groupe ?? ''}</td>}
                  <td>{exemple.positif ? jeu.classes.positif : jeu.classes.negatif}</td>
                  <td>
                    {predit ? jeu.classes.positif : jeu.classes.negatif}
                    <span className={styles.marque}>{juste ? ' ✓' : ' ✗ erreur'}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
