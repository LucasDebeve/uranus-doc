/**
 * Corrige l'erreur « tooltipElem.transition is not a function » au survol des diagrammes Mermaid.
 *
 * Mermaid importe `select` depuis `d3`, qui se déclare sans effet de bord (`sideEffects: false`) :
 * webpack ne charge donc pas `d3-transition`, le module qui ajoute `transition()` aux sélections.
 * Or Mermaid appelle `transition()` à chaque survol d'un nœud (affichage des infobulles). Importer
 * `d3-transition` ajoute la méthode à la sélection de `d3-selection`, partagée avec Mermaid.
 *
 * Garder la version de `d3-transition` du package.json identique à celle qu'utilise `d3` (une
 * seule copie dans node_modules/.pnpm) ; à retirer quand Mermaid importera lui-même le module.
 */
import ExecutionEnvironment from '@docusaurus/ExecutionEnvironment';

// Chargé à part et sans bloquer la page : on ne survole un diagramme qu'après son affichage.
if (ExecutionEnvironment.canUseDOM) {
  void import('d3-transition');
}
