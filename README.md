# Uranus

## Licenses

Ce site utilise [Docusaurus](https://github.com/facebook/docusaurus) sous licence MIT.
Voir le fichier `LICENSE-DOCUSAURUS.txt` pour les détails.

Modification apportées par Lucas Debeve sous licence GPLv3.
Voir le fichier `LICENSE.txt` pour les détails.

Le contenu est sous licence CC BY-NC-ND 4.0.
Voir le fichier `LICENSE-COURS.txt` pour les détails.

## Organisation du site

- `docs/snt/` : cours de SNT (Seconde)
- `docs/nsi/premiere/` et `docs/nsi/terminale/` : cours de NSI, un menu latéral par niveau (voir `sidebars.ts`)
- `versioned_docs/` : archives des années précédentes

Pour ajouter un chapitre, créez un fichier `.mdx` dans le bon dossier : il apparaît automatiquement dans le menu et dans le compteur de la page d'accueil.

## Encadrés de cours

En plus des encadrés de Docusaurus (`:::info`, `:::tip`…), six encadrés sont disponibles :
`:::objectifs`, `:::retenir`, `:::exercice`, `:::correction` (replié, s'ouvre au clic), `:::methode`, `:::vocabulaire`.

```md
::::exercice Exercice 1 : le pendu

Énoncé de l'exercice.

:::correction

La solution, cachée tant qu'on ne clique pas.

:::

::::
```

Le texte après le mot-clé remplace le titre par défaut. Pour mettre un encadré dans un autre, l'encadré extérieur prend un `:` de plus (exemple ci-dessus). Le rendu est dans `src/components/Encadres/`.

## Calendrier de l'année

Les pages « Calendrier de l'année » de chaque niveau lisent `src/data/progression.ts` : chapitres, projets, évaluations et vacances avec leurs dates. L'état « Vu / En cours / À venir » et la prochaine évaluation sont calculés automatiquement chaque jour.

## Entraîneurs

Exercices générés au hasard, à refaire à l'infini, avec correction détaillée (`src/components/Entraineurs/`) :

| Composant | Exemple |
| --- | --- |
| `QCM` | question à choix écrite par l'enseignant, thèmes `serieux` / `ludique` : `<QCM theme="serieux" question="…" choices={[{label: 'CSS', isCorrect: true}, …]} explanation="…" />` (réponses en formule avec `isEquation: true`, ex. `2^32`) |
| `ConversionBases` | `<ConversionBases from={10} to={2} />`, `<ConversionBases bases={[2, 8, 16]} max={500} />` |
| `NombreDeBits` | `<NombreDeBits kinds={['entier', 'somme', 'produit']} />` |
| `ComplementDeux` | `<ComplementDeux bits={8} modes={['coder', 'decoder', 'plage']} />` |
| `Flottants` | `<Flottants modes={['ecriture', 'fini', 'python']} />` |
| `TableVerite` | `<TableVerite deuxVariables />` |
| `AdditionBinaire` | `<AdditionBinaire bits={6} />` |
| `EvaluationSequentielle` | `<EvaluationSequentielle />` |
| `Encodage` | `<Encodage modes={['ascii', 'taille', 'octets', 'mojibake']} />` |
| `ConvertisseurTexte` | outil de conversion de texte et de fichiers entre encodages |
| `Frise/FriseChronologique` | `<FriseChronologique themes={['reseaux']} niveau="moyen" />` (événements dans `src/data/histoire.ts`) |

Pour créer un nouvel entraîneur, partir de `core/Entraineur.tsx` : il gère la question, la vérification, la correction et le score.

## Intelligence artificielle (SNT)

Composants pour le thème sur l'IA (`src/components/IA/`). Tout est calculé dans la page : aucun service d'IA n'est appelé. Les calculs (sans affichage) sont dans des modules testés par `pnpm test:unit`.

### Modèle bigramme

`<Bigramme />` fait suivre aux élèves les trois étapes du programme : choisir un **corpus** (et voir son découpage en jetons), lire le **tableau des mots qui suivent chaque mot** avec leurs fréquences, puis **générer un texte** mot par mot. Chaque tirage au sort est expliqué : la barre de 0 à 100 % est partagée entre les mots possibles, et le nombre tiré tombe dans la zone d'un mot. La vraisemblance du texte obtenu est affichée (« 2 chances sur 9 »), et les textes déjà générés restent listés pour comparer plusieurs générations ou plusieurs corpus.

| Option | Par défaut | Rôle |
| --- | --- | --- |
| `corpus` | tous | Corpus proposés : `{['phrases', 'comptine', 'meteo', 'fable', 'poeme']}` (définis dans `corpus.ts`) ou textes de l'enseignant : `{[{titre: 'Nos phrases', texte: '…'}]}`, les deux pouvant se mélanger. |
| `libre` | `true` | Propose « Mon texte » : l'élève écrit ou colle son propre corpus. |
| `graine` | aucune | Avec une graine (`graine={2027}`), toute la classe obtient les mêmes tirages, dans le même ordre. |
| `longueurMax` | `30` | Nombre maximal de jetons d'un texte généré. |

Un jeton est un mot (« l' » et « herbe » sont séparés) ou un signe de fin de phrase (`.`, `!`, `?`) ; les majuscules et les autres signes sont ignorés. Démonstration : page non listée `docs/snt/modele-bigramme.mdx`.

### Classifieurs : neurone, règle et arbre de décision

`<Neurone />` et `<ArbreDecision />` classent des exemples décrits par deux caractéristiques en deux classes. Ils affichent les exemples dans un nuage de points (rond : classe positive, carré : l'autre ; entourés : mal classés), avec les zones de décision en fond, et le **tableau croisé des erreurs** (matrice de confusion) : réalité en lignes, prédiction en colonnes, chaque case avec son effectif et sa part dans la ligne, puis le taux de réussite. On passe des données d'entraînement aux données de test d'un clic.

- **Neurone** : l'élève règle les deux poids et le seuil avec des curseurs ; la formule, la droite de séparation et le nombre d'erreurs suivent en direct. Une section détaille le calcul pour un exemple.
- **Arbre de décision** : l'élève ajoute des questions (« caractéristique < seuil ? ») et règle leur seuil ; chaque nœud affiche ses effectifs d'entraînement, chaque feuille prédit la classe la plus fréquente. Avec `profondeurMax={1}`, c'est une **règle écrite** (une seule question).

| Option | Composant | Par défaut | Rôle |
| --- | --- | --- | --- |
| `donnees` | les deux | `'animaux'` | Jeu de données : `'animaux'` (chat ou chien), `'fruits'` (pomme mûre ? les pommes vertes sont peu représentées à l'entraînement), `'messages'` (message indésirable ? les lettres d'information sont peu représentées). Ou un jeu fourni (type `JeuDeDonnees` de `src/components/IA/commun/donnees.ts`). |
| `groupes` | les deux | `false` | Résultats **par groupe** (taux de réussite, présence à l'entraînement, tableau de chaque groupe) et mise en évidence d'un groupe : pour l'activité sur les biais (`fruits`, `messages`). |
| `profondeurMax` | arbre | `3` | Nombre maximal de questions successives ; `1` pour une règle écrite. |
| `ajustementAuto` | neurone | `false` | Bouton « Ajuster automatiquement » : l'outil cherche lui-même les poids et le seuil (l'entraînement est hors programme, mais un outil qui le fait peut être utilisé). |
| `depart` | neurone | selon le jeu | Poids et seuil de départ : `{{poids: [0.5, 0.5], seuil: 40}}`. |

Les données sont inventées et toujours identiques (tirées avec une graine fixe) : les résultats d'une classe se comparent. `<TableauErreurs comptage={{vraisPositifs: 12, fauxNegatifs: 3, fauxPositifs: 1, vraisNegatifs: 14}} classes={{positif: 'Chien', negatif: 'Chat'}} />` (dans `commun/`) affiche seul un tableau croisé des erreurs, par exemple pour une correction. Démonstration : page non listée `docs/snt/ia-predictive.mdx`.

### Travaux pratiques en Python (notebooks)

Les cours « focus » (`docs/snt/intelligence-artificielle/`) proposent en téléchargement deux notebooks et le module qu'ils utilisent, servis tels quels depuis `static/notebooks/snt-ia/` :

- `ia_snt.py` : module en français qui simplifie scikit-learn (`charger`, `neurone`, `arbre`, `reseau`, `bigramme`, `ngramme`, `debruiteur`…, liste complète avec `aide()`). Il ne demande que numpy, matplotlib et scikit-learn : il fonctionne dans Jupyter, Capytale et Basthon. Ses jeux `animaux`, `fruits` et `messages` sont **identiques** à ceux des outils du site (même générateur pseudo-aléatoire, mêmes graines) ; le jeu `chiffres` est celui de scikit-learn (1 797 images de 8 × 8 pixels, sans téléchargement).
- `tp-ia-predictive.ipynb` : neurone réglé à la main puis appris, arbres de décision, biais (pommes vertes), réseau de neurones sur les chiffres, surapprentissage, chiffre dessiné par l'élève.
- `tp-ia-generative.ipynb` : modèles bigramme et n-gramme, puis génération d'images de chiffres par débruitage (un petit modèle de diffusion, entraîné en quelques secondes).

Les notebooks sont livrés sans sorties : les élèves les exécutent. Pour les modifier, les ouvrir dans Jupyter ; ne pas laisser de dossier `__pycache__` dans `static/` (il est ignoré par git, mais serait publié par un build local).

## Fiches de révision

Un fichier `fiche.mdx` contenant `<FicheRevision />` dans le dossier d'un chapitre affiche automatiquement tous les encadrés `:::retenir` et `:::vocabulaire` des pages de ce dossier (exemple : `docs/nsi/premiere/representation-donnees/fiche.mdx`).

## Cours en PDF

Au `pnpm build`, chaque cours de l'année en cours est aussi enregistré en PDF à côté de sa page (`…/booleens/` → `…/booleens.pdf`), et un bouton « Télécharger en PDF » apparaît en haut du cours. Les PDF sont générés par un Chromium sans fenêtre (Puppeteer), sans boîte d'impression. Le code est dans `src/plugins/pdf-export/`.

- **Exclure une page** : `pdf: false` dans son front matter, ou l'option `exclude` du plugin dans `docusaurus.config.ts` (les calendriers sont exclus).
- **Retirer les corrections des PDF** : option `corrections: false`.
- **Masquer un élément dans le PDF** : lui ajouter `data-pdf="masquer"` (déjà fait pour les entraîneurs, le QCM et « Signaler une erreur »).
- **Changer la mise en page** (marges, coupures, éléments masqués) : `src/plugins/pdf-export/pdf.css` ; format, en-tête et pied de page : `render.ts`.
- **Construire sans les PDF** (plus rapide) : `PDF_EXPORT=false pnpm build`. En développement (`pnpm start`), aucun PDF n'est généré et le bouton n'apparaît pas.

## Diagrammes

Un bloc de code `mermaid` dans un cours est dessiné en diagramme (organigrammes, arbres, graphes, schémas relationnels, diagrammes de séquence…). Syntaxe : [mermaid.js.org](https://mermaid.js.org/intro/). Les diagrammes suivent le thème clair/sombre et apparaissent dans les PDF.

````md
```mermaid
flowchart TD
    A[Début] --> B{Rivière atteinte ?}
    B -- Non --> C[Faire un pas vers l'Est] --> B
    B -- Oui --> D[Creuser]
```
````

## Éditeur Python

`<PythonEditor>` affiche un éditeur où les élèves modifient et exécutent du Python directement dans la page. Python (Pyodide) est servi par le site lui-même : aucun service tiers. Il ne se télécharge (environ 12 Mo, une seule fois grâce au cache) qu'au moment où l'élève clique dans l'éditeur ou sur « Exécuter ».

Usage minimal (les lignes vides autour du bloc sont obligatoires) :

````mdx
import PythonEditor from '@site/src/components/PythonEditor';

<PythonEditor>

```python
print("Bonjour")
```

</PythonEditor>
````

Toutes les options sont facultatives :

| Option | Par défaut | Rôle |
| --- | --- | --- |
| `title` | aucun | Titre au-dessus de l'éditeur. |
| `tests` | aucun | Expressions vérifiées après le code : `{['aire(2, 3) == 6', 'x > 0']}`. Pour `a == b`, la valeur obtenue est affichée en cas d'échec. Les flottants sont comparés avec une tolérance. |
| `prelude` | aucun | Code exécuté avant celui de l'élève, sans être affiché (`"import math"`, fonctions fournies…). |
| `inputs` | zone vide si le code contient `input()` | Valeurs lues par `input()`, une par élément : `{['Ada', '16']}`. |
| `trace` | `false` | Tableau de suivi des variables après l'exécution : valeur de chaque variable après chaque instruction (500 étapes au plus). `trace` suit toutes les variables, `trace={['i', 'somme']}` choisit les colonnes et leur ordre. |
| `timeout` | `10` | Durée maximale d'une exécution, en secondes (boucle infinie). |
| `readOnly` | `false` | Exemple à exécuter sans le modifier. |
| `lineNumbers` | `true` | Numéros de ligne. |
| `maxLines` | `20` | Hauteur maximale de l'éditeur, en lignes. |
| `autoRun` | `false` | Exécute le code dès que l'éditeur apparaît à l'écran. |
| `persist` | `true` | Garde le code modifié par l'élève sur son appareil. |
| `id` | automatique | Identifiant du brouillon, si deux éditeurs d'une page ont le même code de départ. |

Pour les élèves : Ctrl (ou ⌘) + Entrée exécute ; les erreurs sont expliquées en français, avec la ligne fautive surlignée ; « Arrêter » interrompt un programme ; « Réinitialiser » rétablit le code de départ (annulable avec Ctrl + Z).

Seule la bibliothèque standard de Python est disponible (pas de numpy, matplotlib ni turtle). Code : `src/components/PythonEditor/` (le code Python d'exécution est dans `runner.py`) ; copie de Pyodide : `src/plugins/pyodide/`.

## Mode vidéoprojecteur

Le bouton « Projeter » en haut de chaque cours (sur ordinateur) passe en plein écran, agrandit le texte et masque les menus, le sommaire et le pied de page. Une petite barre en bas à droite règle la taille du texte (A− / A+). Échap ou « Quitter » revient à l'affichage normal. Le mode reste actif en changeant de cours, jusqu'à la fermeture de l'onglet.

- **Masquer un élément pendant la projection** : lui ajouter `data-projecteur="masquer"`.
- Code : `src/components/Projecteur/` ; mise en page : section « Mode vidéoprojecteur » de `src/css/custom.css`.

## Hors connexion (PWA)

Le site peut s'installer comme une application (téléphone, ordinateur : « Installer » ou « Ajouter à l'écran d'accueil » dans le navigateur).

- **Dans un onglet du navigateur**, rien n'est téléchargé à l'avance : le site fonctionne comme un site ordinaire et la dernière version s'affiche toujours.
- **Une fois installé**, le site devient consultable sans réseau : à la première ouverture de l'application, elle enregistre les cours de l'année en cours (pas les archives ni les PDF, environ 14 Mo). Quand une nouvelle version est publiée, une fenêtre propose de recharger.
- **Python (Pyodide, environ 12 Mo)** est enregistré dans les deux cas, mais seulement à la première exécution d'un éditeur Python : il fonctionne ensuite sans réseau (`src/pwa/sw-custom.js`).

Réglages : plugin `@docusaurus/plugin-pwa` dans `docusaurus.config.ts` (option `offlineModeActivationStrategies` : `appInstalled` et `standalone`, c'est-à-dire application installée ou ouverte en plein écran) ; nom et icônes : `static/manifest.json` et `static/img/pwa/`.

## Tests

`pnpm test:unit` teste les calculs des composants (sans navigateur, en quelques secondes) : fichiers `tests/unit/*.test.mjs`.

`pnpm test:e2e` ouvre le site construit (lancer `pnpm build` avant) dans Chromium et vérifie :

- que **chaque page** du plan du site s'affiche sans erreur dans la console (scripts, ressources introuvables, hydratation React) ;
- que **l'éditeur Python** exécute du code, affiche le tableau de suivi et explique une erreur (cours sur les boucles).

GitHub lance les tests unitaires avant le build, et ces tests-là après : sur une pull request, et avant chaque mise en ligne, qui est bloquée en cas d'échec.

**« Minified React error #418 »** : le HTML produit au build diffère de ce que le navigateur affiche au chargement. Causes habituelles : une date, `window` ou `localStorage` lus pendant le rendu (à lire dans un `useEffect`), ou du HTML invalide, comme un `<p>` dans un `<p>` (dans un `.mdx`, écrire le contenu de `<details>` en Markdown, séparé de `<summary>` par une ligne vide, plutôt qu'entre des balises `<p>`).

## Orthographe

`pnpm spellcheck` vérifie l'orthographe des cours et du blog (français et anglais) en ignorant le code, les formules et les composants. Il est aussi lancé par GitHub à chaque envoi qui touche aux cours (workflow « Orthographe ») : les fautes sont signalées sur les lignes concernées, sans bloquer la mise en ligne.

- **Mot correct signalé** (nom propre, sigle…) : l'ajouter à `.cspell/mots-du-site.txt`.
- **Passage à ne pas vérifier** : l'entourer de `{/* cspell:disable */}` et `{/* cspell:enable */}`.
- Réglages : `cspell.config.yaml`.

## Signaler une erreur

Le lien en bas de chaque cours ouvre un ticket GitHub pré-rempli. Pour utiliser un autre moyen (formulaire, ENT…), modifier `src/config/feedback.ts`.

## Thèmes saisonniers

Les périodes (hiver, Halloween, journée de π…) sont définies dans `src/seasons/seasons.ts`. Ajoutez une entrée pour créer un nouvel événement.

## Accessibilité

Les réglages (taille du texte, police OpenDyslexic, contraste, animations…) sont gérés dans `src/components/A11y/` et expliqués aux élèves sur la page `/accessibilite/`.

### Installation

```
$ pnpm install
```

### Local Development

```
$ pnpm start
```

This command starts a local development server and opens up a browser window. Most changes are reflected live without having to restart the server.

### Build

```
$ pnpm build
```

This command generates static content into the `build` directory and can be served using any static contents hosting service.

### Deployment

Using SSH:

```
$ USE_SSH=true pnpm deploy
```

Not using SSH:

```
$ GIT_USER=<Your GitHub username> pnpm deploy
```

If you are using GitHub pages for hosting, this command is a convenient way to build the website and push to the `gh-pages` branch.
