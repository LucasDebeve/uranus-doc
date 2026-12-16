"""
ia_snt : un petit module pour manipuler l'intelligence artificielle en SNT.

Il cache les détails de scikit-learn pour garder l'essentiel : des données, un modèle qu'on
entraîne, puis qu'on évalue ou qu'on utilise pour générer.

    from ia_snt import *
    aide()                       # la liste des commandes

IA prédictive
    donnees = charger("animaux")         # "animaux", "fruits", "messages" ou "chiffres"
    modele = arbre(profondeur=2)         # ou neurone(), ou reseau()
    modele.entrainer(donnees)
    modele.evaluer(donnees)

IA générative
    modele = bigramme(corpus("fable"))
    modele.generer(debut="le")

    images = charger("chiffres")
    d = debruiteur()
    d.entrainer(images)
    d.generer(chiffre=3)

Les jeux "animaux", "fruits" et "messages" sont exactement ceux des outils interactifs du site
(mêmes valeurs, mêmes exemples de test). Fonctionne dans Jupyter, Capytale et Basthon
(numpy, matplotlib et scikit-learn suffisent).
"""

import math
import random as _random
import re
import time
import warnings

import matplotlib.pyplot as plt
import numpy as np

warnings.filterwarnings("ignore", module="sklearn")

__all__ = [
    "aide", "charger", "JEUX",
    "neurone", "arbre", "reseau", "dessin", "afficher_images",
    "corpus", "CORPUS", "decouper", "bigramme", "ngramme",
    "bruiter", "afficher_bruitage", "debruiteur",
]


def aide():
    """Affiche la liste des commandes du module."""
    print("""Commandes du module ia_snt
==========================

DONNÉES
  donnees = charger("animaux")     jeux : animaux, fruits, messages, chiffres
  print(donnees)                   description du jeu de données
  donnees.afficher()               nuage de points (ou images pour "chiffres")
  donnees.exemples(5)              les 5 premiers exemples d'entraînement

IA PRÉDICTIVE
  modele = neurone()                         un neurone, réglé par l'entraînement
  modele = neurone(poids=[0.5, 0.5], seuil=40)   un neurone réglé à la main
  modele = arbre(profondeur=2)               un arbre de décision
  modele = reseau(neurones=[16])             un réseau de neurones (une couche de 16)
  modele.entrainer(donnees)                  apprentissage sur les données d'entraînement
  print(modele)                              la règle apprise (paramètres, questions…)
  modele.predire([20, 50])                   la classe prédite pour un nouvel exemple
  modele.evaluer(donnees)                    taux de réussite et tableau croisé des erreurs
  modele.evaluer(donnees, partie="entrainement")
  modele.evaluer(donnees, groupes=True)      réussite groupe par groupe (biais)
  modele.taux_de_reussite(donnees)           le taux de réussite seul (un nombre)
  modele.afficher(donnees)                   zones de décision (jeux à 2 caractéristiques)
  modele.afficher_erreurs(donnees)           images mal classées (jeu "chiffres")
  dessin(\"\"\"...\"\"\")                         un chiffre dessiné avec # et .

IA GÉNÉRATIVE : TEXTE
  texte = corpus("fable")          corpus : """ + ", ".join(CORPUS) + """
  decouper(texte)                  la liste des jetons
  modele = bigramme(texte)         modèle bigramme (le mot suivant dépend du mot précédent)
  modele = ngramme(texte, n=3)     le mot suivant dépend des n - 1 mots précédents
  modele.suivants("le")            les mots qui peuvent suivre, et leurs probabilités
  modele.generer(debut="le", longueur=20, graine=1)

IA GÉNÉRATIVE : IMAGES
  images = charger("chiffres")
  bruiter(image, niveau=0.5)       ajoute du bruit (niveau entre 0 et 1)
  afficher_bruitage(image)         l'image de plus en plus bruitée
  d = debruiteur()
  d.entrainer(images)              le réseau apprend à enlever le bruit
  d.debruiter(image_bruitee, niveau=0.5, chiffre=3)
  d.generer(chiffre=3)             génère une image en partant d'un bruit pur
  d.generer_plusieurs(chiffre=3, nombre=8)
""")


# =============================================================================================
# Hasard reproductible : le même générateur que les outils du site (mulberry32, Box-Muller)
# =============================================================================================

_M32 = 0xFFFFFFFF


def _hasard(graine):
    """Tirages entre 0 et 1, identiques à createRandom(graine) dans le site (mulberry32)."""
    etat = graine & _M32

    def tirer():
        nonlocal etat
        etat = (etat + 0x6D2B79F5) & _M32
        t = etat
        t = ((t ^ (t >> 15)) * (t | 1)) & _M32
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & _M32)) & _M32
        return ((t ^ (t >> 14)) & _M32) / 4294967296

    return tirer


def _normale(tirer, moyenne, ecart):
    u = 1 - tirer()
    v = tirer()
    return moyenne + ecart * math.sqrt(-2 * math.log(u)) * math.cos(2 * math.pi * v)


# =============================================================================================
# Jeux de données
# =============================================================================================

class Donnees:
    """Un jeu de données étiqueté, partagé en exemples d'entraînement et exemples de test."""

    def __init__(self, nom, titre, description, caracteristiques, classes, X, y, test,
                 groupes=None, positif=None, bornes=None, images=False):
        self.nom = nom
        self.titre = titre
        self.description = description
        self.caracteristiques = list(caracteristiques)
        self.classes = list(classes)
        self.X = np.asarray(X, dtype=float)
        self.y = np.asarray(y, dtype=object)
        self.test = np.asarray(test, dtype=bool)
        self.groupes = None if groupes is None else np.asarray(groupes, dtype=object)
        self.positif = positif
        self.bornes = bornes
        self.images = images

    def partie(self, partie):
        """Indices des exemples d'une partie : "entrainement", "test" ou "tout"."""
        if partie == "entrainement":
            return ~self.test
        if partie == "test":
            return self.test
        if partie == "tout":
            return np.ones(len(self.y), dtype=bool)
        raise ValueError('partie doit valoir "entrainement", "test" ou "tout".')

    def __repr__(self):
        n_test = int(self.test.sum())
        lignes = [
            f"{self.titre}",
            f"  {self.description}",
            f"  Caractéristiques : {', '.join(self.caracteristiques)}"
            if not self.images else f"  Caractéristiques : {len(self.caracteristiques)} pixels (image 8 × 8)",
            f"  Classes : {', '.join(self.classes)}",
            f"  {len(self.y) - n_test} exemples d'entraînement, {n_test} exemples de test",
        ]
        if self.groupes is not None:
            noms = list(dict.fromkeys(self.groupes))
            details = []
            for g in noms:
                dans = self.groupes == g
                details.append(f"{g} ({int((dans & ~self.test).sum())} entr. / {int((dans & self.test).sum())} test)")
            lignes.append(f"  Groupes : {', '.join(details)}")
        return "\n".join(lignes)

    def exemples(self, nombre=5, partie="entrainement"):
        """Affiche les premiers exemples sous forme de tableau."""
        indices = np.flatnonzero(self.partie(partie))[:nombre]
        if self.images:
            afficher_images([self.X[i] for i in indices], [f"« {self.y[i]} »" for i in indices])
            return
        entetes = self.caracteristiques + ["Classe"] + (["Groupe"] if self.groupes is not None else [])
        lignes = []
        for i in indices:
            ligne = [_nombre(v) for v in self.X[i]] + [str(self.y[i])]
            if self.groupes is not None:
                ligne.append(str(self.groupes[i]))
            lignes.append(ligne)
        _imprimer_tableau(entetes, lignes)

    def afficher(self, partie="entrainement"):
        """Nuage de points des exemples (ou quelques images pour le jeu "chiffres")."""
        if self.images:
            indices = np.flatnonzero(self.partie(partie))[:30]
            afficher_images([self.X[i] for i in indices], [f"« {self.y[i]} »" for i in indices], colonnes=10)
            return
        _nuage(self, None, partie)
        plt.show()


def _arrondir(valeur, mini, maxi, pas):
    borne = min(maxi, max(mini, valeur))
    decimales = len(str(pas).split(".")[1]) if "." in str(pas) else 0
    return round(math.floor(borne / pas + 0.5) * pas, decimales)


def _generer(graine, caracteristiques, paquets):
    tirer = _hasard(graine)
    X, y, test, groupes = [], [], [], []
    for p in paquets:
        for i in range(p["entrainement"] + p["test"]):
            X.append([
                _arrondir(_normale(tirer, p["moyennes"][k], p["ecarts"][k]), *caracteristiques[k][2:])
                for k in range(2)
            ])
            y.append(p["classe"])
            groupes.append(p.get("groupe"))
            test.append(i >= p["entrainement"])
    return X, y, test, groupes


# Même description que src/components/IA/commun/donnees.ts : (nom, unité, min, max, pas).
JEUX = {
    "animaux": {
        "titre": "Chat ou chien ?",
        "description": "Reconnaître un chien d'après sa masse et sa taille au garrot.",
        "caracteristiques": [("Masse", "kg", 0, 45, 0.1), ("Taille", "cm", 10, 80, 1)],
        "classes": ("Chien", "Chat"),
        "graine": 11,
        "paquets": [
            {"classe": "Chat", "entrainement": 20, "test": 20, "moyennes": [4.5, 25], "ecarts": [1.1, 3]},
            {"classe": "Chien", "entrainement": 20, "test": 20, "moyennes": [19, 47], "ecarts": [9, 12]},
        ],
    },
    "fruits": {
        "titre": "Pomme mûre ?",
        "description": "Reconnaître une pomme mûre d'après la couleur rouge de sa peau et sa fermeté.",
        "caracteristiques": [("Couleur rouge", "%", 0, 100, 1), ("Fermeté", "sur 10", 0, 10, 0.1)],
        "classes": ("Mûre", "Pas mûre"),
        "graine": 27,
        "paquets": [
            {"classe": "Mûre", "groupe": "Pommes rouges", "entrainement": 17, "test": 12, "moyennes": [78, 5], "ecarts": [9, 1.2]},
            {"classe": "Pas mûre", "groupe": "Pommes rouges", "entrainement": 17, "test": 12, "moyennes": [38, 6.6], "ecarts": [11, 1.2]},
            {"classe": "Mûre", "groupe": "Pommes vertes", "entrainement": 3, "test": 8, "moyennes": [8, 3.4], "ecarts": [5, 0.7]},
            {"classe": "Pas mûre", "groupe": "Pommes vertes", "entrainement": 3, "test": 8, "moyennes": [6, 7.8], "ecarts": [4, 0.7]},
        ],
    },
    "messages": {
        "titre": "Message indésirable ?",
        "description": "Repérer les messages indésirables d'après leur nombre de liens et leur part de mots en majuscules.",
        "caracteristiques": [("Liens", "liens", 0, 25, 1), ("Majuscules", "% des mots", 0, 80, 1)],
        "classes": ("Indésirable", "Légitime"),
        "graine": 5,
        "paquets": [
            {"classe": "Indésirable", "groupe": "Publicités", "entrainement": 18, "test": 14, "moyennes": [12, 24], "ecarts": [4, 9]},
            {"classe": "Légitime", "groupe": "Messages personnels", "entrainement": 19, "test": 14, "moyennes": [1.5, 10], "ecarts": [1.5, 6]},
            {"classe": "Légitime", "groupe": "Lettres d'information", "entrainement": 3, "test": 12, "moyennes": [14, 6], "ecarts": [4, 3]},
        ],
    },
    "chiffres": {
        "titre": "Chiffres écrits à la main",
        "description": "Reconnaître le chiffre (de 0 à 9) écrit sur une petite image de 8 × 8 pixels.",
    },
}


def charger(nom):
    """Charge un jeu de données : "animaux", "fruits", "messages" ou "chiffres"."""
    if nom not in JEUX:
        raise ValueError(f"Jeu de données inconnu : {nom!r}. Jeux disponibles : {', '.join(JEUX)}.")
    if nom == "chiffres":
        return _charger_chiffres()
    jeu = JEUX[nom]
    X, y, test, groupes = _generer(jeu["graine"], jeu["caracteristiques"], jeu["paquets"])
    a_groupes = any(g is not None for g in groupes)
    return Donnees(
        nom, jeu["titre"], jeu["description"],
        [f"{c[0]} ({c[1]})" for c in jeu["caracteristiques"]],
        jeu["classes"], X, y, test,
        groupes=groupes if a_groupes else None,
        positif=jeu["classes"][0],
        bornes=[(c[2], c[3]) for c in jeu["caracteristiques"]],
    )


def _charger_chiffres():
    # 1 797 images de 8 × 8 pixels livrées avec scikit-learn (pas de téléchargement).
    from sklearn.datasets import load_digits
    chiffres = load_digits()
    test = np.zeros(len(chiffres.target), dtype=bool)
    test[_random.Random(2027).sample(range(len(test)), 450)] = True
    jeu = JEUX["chiffres"]
    return Donnees(
        "chiffres", jeu["titre"], jeu["description"],
        [f"pixel {i + 1}" for i in range(64)], [str(c) for c in range(10)],
        chiffres.data, [str(c) for c in chiffres.target], test, images=True,
    )


# =============================================================================================
# Affichage
# =============================================================================================

_COULEURS = ["#1f6fbf", "#d1495b"]
_COULEURS_GROUPES = ["#1f6fbf", "#2a9d4b", "#e08a00", "#8e5bd0"]


def _nombre(v):
    return f"{v:g}" if isinstance(v, (int, float, np.floating, np.integer)) else str(v)


def _pourcentage(a, b):
    return f"{round(100 * a / b)} %" if b else "—"


def _nom_classe(c):
    """« 5 » plutôt que 5 : pour qu'on ne confonde pas une classe nommée par un chiffre avec un effectif."""
    return f"« {c} »" if str(c).isdigit() else str(c)


def _imprimer_tableau(entetes, lignes):
    largeurs = [max(len(str(x)) for x in col) for col in zip(entetes, *lignes)]
    print("  ".join(str(e).ljust(l) for e, l in zip(entetes, largeurs)))
    print("  ".join("─" * l for l in largeurs))
    for ligne in lignes:
        print("  ".join(str(c).ljust(l) for c, l in zip(ligne, largeurs)))


def afficher_images(images, titres=None, colonnes=8, taille=1.3):
    """Affiche une liste d'images de 8 × 8 pixels (valeurs de 0 à 16)."""
    images = [None if im is None else np.asarray(im, dtype=float).reshape(8, 8) for im in images]
    if not images:
        print("(aucune image)")
        return
    colonnes = min(colonnes, len(images))
    lignes = math.ceil(len(images) / colonnes)
    fig, axes = plt.subplots(lignes, colonnes, figsize=(taille * colonnes, taille * 1.25 * lignes), squeeze=False)
    for k, ax in enumerate(axes.flat):
        ax.axis("off")
        if k < len(images) and images[k] is not None:
            ax.imshow(images[k], cmap="gray_r", vmin=0, vmax=16, interpolation="nearest")
            if titres:
                ax.set_title(titres[k], fontsize=9)
    plt.tight_layout()
    plt.show()


def _nuage(donnees, modele, partie):
    """Nuage de points ; avec un modèle, les zones de décision en couleur de fond."""
    fig, ax = plt.subplots(figsize=(8.5, 5))
    (xmin, xmax), (ymin, ymax) = donnees.bornes
    if modele is not None:
        xx, yy = np.meshgrid(np.linspace(xmin, xmax, 300), np.linspace(ymin, ymax, 300))
        z = modele._predire_tableau(np.c_[xx.ravel(), yy.ravel()]) == donnees.positif
        ax.contourf(xx, yy, z.reshape(xx.shape).astype(float), levels=[-0.5, 0.5, 1.5],
                    colors=["#fbe3e6", "#dceaf8"])
    dans = donnees.partie(partie)
    marques = {donnees.classes[0]: "o", donnees.classes[1]: "s"}
    groupes = list(dict.fromkeys(donnees.groupes)) if donnees.groupes is not None else [None]
    for k, classe in enumerate(donnees.classes):
        for g, groupe in enumerate(groupes):
            masque = dans & (donnees.y == classe)
            if groupe is not None:
                masque &= donnees.groupes == groupe
            if not masque.any():
                continue
            etiquette = classe if groupe is None else f"{classe} – {groupe}"
            # La forme indique la classe (rond : positive, carré : négative) ; la couleur, le groupe.
            ax.scatter(donnees.X[masque, 0], donnees.X[masque, 1], marker=marques[classe], s=45,
                       color=_COULEURS[k] if groupe is None else _COULEURS_GROUPES[g % len(_COULEURS_GROUPES)],
                       edgecolor="white", linewidth=0.8, label=etiquette, zorder=3)
    if modele is not None:
        erreurs = dans & (modele._predire_tableau(donnees.X) != donnees.y)
        if erreurs.any():
            ax.scatter(donnees.X[erreurs, 0], donnees.X[erreurs, 1], s=170, facecolors="none",
                       edgecolors="black", linewidth=1.5, label="Erreur", zorder=4)
    ax.set_xlim(xmin, xmax)
    ax.set_ylim(ymin, ymax)
    ax.set_xlabel(donnees.caracteristiques[0])
    ax.set_ylabel(donnees.caracteristiques[1])
    nom_partie = {"entrainement": "données d'entraînement", "test": "données de test", "tout": "toutes les données"}[partie]
    ax.set_title(f"{donnees.titre} ({nom_partie})")
    ax.legend(loc="upper left", bbox_to_anchor=(1.02, 1), fontsize=8, frameon=False)
    ax.grid(alpha=0.3)
    fig.tight_layout()
    return ax


# =============================================================================================
# IA prédictive : modèles
# =============================================================================================

class _Modele:
    nom = "Modèle"

    def __init__(self):
        self._donnees = None
        self._sk = None
        self._entraine = False

    # À définir dans chaque modèle
    def _apprendre(self, X, y):
        raise NotImplementedError

    def _predire_tableau(self, X):
        return self._sk.predict(X)

    def _verifier(self):
        if not self._entraine:
            raise RuntimeError("Le modèle n'est pas encore entraîné : utilisez d'abord modele.entrainer(donnees).")

    def entrainer(self, donnees, message=True):
        """Apprentissage : ajuste les paramètres sur les données d'entraînement (pas sur le test)."""
        self._donnees = donnees
        dans = donnees.partie("entrainement")
        debut = time.perf_counter()
        self._apprendre(donnees.X[dans], donnees.y[dans])
        self._entraine = True
        duree = time.perf_counter() - debut
        if message:
            print(f"{self.nom} entraîné sur {int(dans.sum())} exemples en {duree:.1f} s.")
        return None

    def taux_de_reussite(self, donnees=None, partie="test"):
        """Pourcentage d'exemples bien classés (un nombre entre 0 et 100)."""
        self._verifier()
        donnees = donnees if donnees is not None else self._donnees
        dans = donnees.partie(partie)
        return round(100 * float(np.mean(self._predire_tableau(donnees.X[dans]) == donnees.y[dans])), 1)

    def predire(self, exemple):
        """Classe prédite pour un exemple (liste de valeurs), ou pour une liste d'exemples."""
        self._verifier()
        tableau = np.asarray(exemple, dtype=float)
        if tableau.ndim == 1:
            return str(self._predire_tableau(tableau.reshape(1, -1))[0])
        return [str(c) for c in self._predire_tableau(tableau)]

    def evaluer(self, donnees=None, partie="test", groupes=False):
        """Taux de réussite et tableau croisé des erreurs (réalité en lignes, prédiction en colonnes)."""
        self._verifier()
        donnees = donnees if donnees is not None else self._donnees
        dans = donnees.partie(partie)
        if groupes:
            if donnees.groupes is None:
                print("Ce jeu de données n'a pas de groupes.")
            else:
                for g in dict.fromkeys(donnees.groupes):
                    print(f"\n▶ Groupe : {g}")
                    self._tableau(donnees, dans & (donnees.groupes == g), partie)
                return None
        return self._tableau(donnees, dans, partie)

    def _tableau(self, donnees, masque, partie):
        reel = donnees.y[masque]
        predit = self._predire_tableau(donnees.X[masque])
        bien = int((reel == predit).sum())
        nom_partie = {"entrainement": "les données d'entraînement", "test": "les données de test", "tout": "toutes les données"}[partie]
        print(f"Taux de réussite sur {nom_partie} : {_pourcentage(bien, len(reel))} ({bien} bien classés sur {len(reel)})\n")
        classes = donnees.classes
        lignes = []
        for c in classes:
            de_c = reel == c
            n = int(de_c.sum())
            if n == 0 and len(classes) == 2 and len(reel):
                continue  # Groupe d'une seule classe (ex. : les publicités sont toutes indésirables).
            cellules = []
            for p in classes:
                k = int((de_c & (predit == p)).sum())
                cellules.append(f"{k} ({_pourcentage(k, n)})" if len(classes) == 2 else str(k))
            lignes.append([c] + cellules + ([] if len(classes) == 2 else [_pourcentage(int((de_c & (predit == c)).sum()), n)]))
        entetes = ["Réalité ↓  Prédiction →"] + classes + ([] if len(classes) == 2 else ["Réussite"])
        _imprimer_tableau(entetes, lignes)
        if len(classes) == 2:
            pos, neg = classes
            fn = int(((reel == pos) & (predit == neg)).sum())
            fp = int(((reel == neg) & (predit == pos)).sum())
            print(f"\nFaux négatifs : {fn} ({pos} prédit {neg}) ; faux positifs : {fp} ({neg} prédit {pos}).")
        return None

    def afficher(self, donnees=None, partie="entrainement"):
        """Zones de décision du modèle, avec les exemples (les erreurs sont entourées)."""
        self._verifier()
        donnees = donnees if donnees is not None else self._donnees
        if donnees.images:
            print("Les zones de décision ne s'affichent que pour un jeu à 2 caractéristiques. "
                  "Essayez modele.afficher_erreurs(donnees).")
            return
        _nuage(donnees, self, partie)
        plt.show()

    def afficher_erreurs(self, donnees=None, nombre=24):
        """Images de test mal classées (jeu "chiffres") : réalité → prédiction."""
        self._verifier()
        donnees = donnees if donnees is not None else self._donnees
        dans = np.flatnonzero(donnees.test)
        predit = self._predire_tableau(donnees.X[dans])
        erreurs = [(i, p) for i, p in zip(dans, predit) if donnees.y[i] != p][:nombre]
        print(f"{len(erreurs)} erreurs affichées (titre : réalité → prédiction).")
        if donnees.images:
            afficher_images([donnees.X[i] for i, _ in erreurs], [f"{donnees.y[i]} → {p}" for i, p in erreurs])
        else:
            _imprimer_tableau(donnees.caracteristiques + ["Réalité", "Prédiction"],
                              [[_nombre(v) for v in donnees.X[i]] + [donnees.y[i], p] for i, p in erreurs])


class _Neurone(_Modele):
    nom = "Neurone"

    def __init__(self, poids=None, seuil=None):
        super().__init__()
        self.poids = None if poids is None else [float(w) for w in poids]
        self.seuil = None if seuil is None else float(seuil)
        self._classes = None
        if (poids is None) != (seuil is None):
            raise ValueError("Pour régler le neurone à la main, donnez à la fois les poids et le seuil.")
        self._entraine = poids is not None

    def entrainer(self, donnees, message=True):
        self._classes = donnees.classes
        return super().entrainer(donnees, message)

    def _apprendre(self, X, y):
        from sklearn.linear_model import LogisticRegression
        cible = (y == self._classes[0]).astype(int)
        sk = LogisticRegression(max_iter=10_000).fit(X, cible)
        self.poids = [float(w) for w in sk.coef_[0]]
        self.seuil = float(-sk.intercept_[0])

    def _predire_tableau(self, X):
        if self._classes is None:
            raise RuntimeError("Le neurone ne connaît pas encore les classes : utilisez modele.afficher(donnees) "
                               "ou modele.evaluer(donnees), ou entraînez-le.")
        somme = np.asarray(X, dtype=float) @ np.asarray(self.poids)
        return np.where(somme >= self.seuil, self._classes[0], self._classes[1]).astype(object)

    def somme(self, exemple):
        """Somme pondérée calculée par le neurone pour un exemple."""
        self._verifier()
        return float(np.dot(exemple, self.poids))

    def evaluer(self, donnees=None, partie="test", groupes=False):
        if donnees is not None and self._classes is None:
            self._classes, self._donnees = donnees.classes, donnees
        return super().evaluer(donnees, partie, groupes)

    def afficher(self, donnees=None, partie="entrainement"):
        if donnees is not None and self._classes is None:
            self._classes, self._donnees = donnees.classes, donnees
        return super().afficher(donnees, partie)

    def __repr__(self):
        if self.poids is None:
            return "Neurone non entraîné."
        noms = (self._donnees.caracteristiques if self._donnees is not None
                else [f"caractéristique {i + 1}" for i in range(len(self.poids))])
        termes = " + ".join(f"{w:.2f} × {n}" for w, n in zip(self.poids, noms))
        oui, non = self._classes if self._classes else ("classe positive", "classe négative")
        return (f"Neurone : poids {[round(w, 2) for w in self.poids]}, seuil {self.seuil:.2f}\n"
                f"  {oui} si {termes} ≥ {self.seuil:.2f}\n  {non} sinon")


class _Arbre(_Modele):
    nom = "Arbre de décision"

    def __init__(self, profondeur=2):
        super().__init__()
        self.profondeur = profondeur

    def _apprendre(self, X, y):
        from sklearn.tree import DecisionTreeClassifier
        self._sk = DecisionTreeClassifier(max_depth=self.profondeur, random_state=0).fit(X, y)

    def __repr__(self):
        if not self._entraine:
            return f"Arbre de décision (profondeur {self.profondeur}) non entraîné."
        arbre_sk = self._sk.tree_
        noms = self._donnees.caracteristiques
        classes = self._sk.classes_
        lignes = [f"Arbre de décision (profondeur {self._sk.get_depth()}, {self._sk.get_n_leaves()} feuilles)"]

        def feuille(noeud):
            effectifs = arbre_sk.value[noeud][0] * arbre_sk.n_node_samples[noeud]
            effectifs = np.round(effectifs).astype(int)
            detail = ", ".join(f"{e} {_nom_classe(c)}" for c, e in zip(classes, effectifs) if e)
            return f"→ {_nom_classe(classes[int(np.argmax(effectifs))])}   ({detail})"

        def parcourir(noeud, prefixe, profondeur):
            gauche, droite = arbre_sk.children_left[noeud], arbre_sk.children_right[noeud]
            if gauche == -1:
                lignes[-1] += "  " + feuille(noeud)
                return
            if profondeur >= 4:
                lignes[-1] += "  → … (la suite de l'arbre n'est pas affichée)"
                return
            nom = noms[arbre_sk.feature[noeud]]
            seuil = arbre_sk.threshold[noeud]
            lignes.append(f"{prefixe}{nom} ≤ {seuil:.4g} ?")
            lignes.append(f"{prefixe}├─ oui")
            parcourir(gauche, prefixe + "│    ", profondeur + 1)
            lignes.append(f"{prefixe}└─ non")
            parcourir(droite, prefixe + "     ", profondeur + 1)

        if arbre_sk.children_left[0] == -1:
            lignes.append(feuille(0))
        else:
            parcourir(0, "", 0)
        return "\n".join(lignes)


class _Reseau(_Modele):
    nom = "Réseau de neurones"

    def __init__(self, neurones=(16,), graine=0):
        super().__init__()
        self.neurones = tuple(neurones) if isinstance(neurones, (list, tuple)) else (int(neurones),)
        self.graine = graine

    def _apprendre(self, X, y):
        from sklearn.neural_network import MLPClassifier
        from sklearn.pipeline import make_pipeline
        from sklearn.preprocessing import StandardScaler
        self._sk = make_pipeline(
            StandardScaler(),
            MLPClassifier(hidden_layer_sizes=self.neurones, max_iter=2000, random_state=self.graine),
        ).fit(X, y)

    @property
    def nombre_de_parametres(self):
        self._verifier()
        mlp = self._sk[-1]
        return int(sum(w.size for w in mlp.coefs_) + sum(b.size for b in mlp.intercepts_))

    def __repr__(self):
        if not self._entraine:
            return f"Réseau de neurones (couches cachées : {list(self.neurones)}) non entraîné."
        entree = len(self._donnees.caracteristiques)
        sortie = len(self._donnees.classes) if len(self._donnees.classes) > 2 else 1
        couches = " → ".join([f"{entree} entrées"] + [f"{n} neurones" for n in self.neurones] + [f"{sortie} sortie(s)"])
        return f"Réseau de neurones : {couches}\n  {self.nombre_de_parametres} paramètres (poids et seuils) réglés par l'entraînement"


def neurone(poids=None, seuil=None):
    """Un neurone artificiel. Sans argument, ses poids et son seuil seront appris ;
    avec poids=[…] et seuil=…, il est réglé à la main (pas besoin de l'entraîner)."""
    return _Neurone(poids, seuil)


def arbre(profondeur=2):
    """Un arbre de décision ; profondeur = nombre maximal de questions successives."""
    return _Arbre(profondeur)


def reseau(neurones=(16,), graine=0):
    """Un réseau de neurones ; neurones = nombre de neurones de chaque couche cachée, ex. [16] ou [32, 16]."""
    return _Reseau(neurones, graine)


def dessin(texte):
    """Transforme un dessin de 8 lignes de 8 caractères en image : # = noir, + = gris, . = blanc."""
    lignes = [l.strip() for l in texte.strip().splitlines() if l.strip()]
    if len(lignes) != 8 or any(len(l) != 8 for l in lignes):
        raise ValueError("Le dessin doit faire 8 lignes de 8 caractères (# pour noir, + pour gris, . pour blanc).")
    valeurs = {"#": 16, "+": 8, ".": 0, " ": 0}
    try:
        return [valeurs[c] for l in lignes for c in l]
    except KeyError as e:
        raise ValueError(f"Caractère non reconnu dans le dessin : {e.args[0]!r} (utilisez #, + et .).") from None


# =============================================================================================
# IA générative : modèle de langue n-gramme (comme le composant Bigramme du site)
# =============================================================================================

CORPUS = {
    "phrases": "Le chat mange. Le chat dort. Le chien mange la soupe. La souris mange le fromage. Le chien dort.",
    "comptine": """Une souris verte
Qui courait dans l'herbe,
Je l'attrape par la queue,
Je la montre à ces messieurs.
Ces messieurs me disent :
Trempez-la dans l'huile,
Trempez-la dans l'eau,
Ça fera un escargot tout chaud.""",
    "meteo": """Demain, le temps sera ensoleillé sur la Bretagne. Le vent sera faible sur la côte.
Demain, le ciel sera nuageux sur les Alpes. La pluie sera forte sur la côte.
Le temps sera doux dans le Sud. Demain, le vent sera fort sur les Alpes.
Le ciel sera gris sur la Bretagne. La neige sera abondante sur les Alpes.""",
    "fable": """Maître Corbeau, sur un arbre perché,
Tenait en son bec un fromage.
Maître Renard, par l'odeur alléché,
Lui tint à peu près ce langage :
« Hé ! bonjour, Monsieur du Corbeau.
Que vous êtes joli ! que vous me semblez beau !
Sans mentir, si votre ramage
Se rapporte à votre plumage,
Vous êtes le Phénix des hôtes de ces bois. »
À ces mots le Corbeau ne se sent pas de joie ;
Et pour montrer sa belle voix,
Il ouvre un large bec, laisse tomber sa proie.
Le Renard s'en saisit, et dit : « Mon bon Monsieur,
Apprenez que tout flatteur
Vit aux dépens de celui qui l'écoute :
Cette leçon vaut bien un fromage, sans doute. »
Le Corbeau, honteux et confus,
Jura, mais un peu tard, qu'on ne l'y prendrait plus.""",
    "poeme": """Demain, dès l'aube, à l'heure où blanchit la campagne,
Je partirai. Vois-tu, je sais que tu m'attends.
J'irai par la forêt, j'irai par la montagne.
Je ne puis demeurer loin de toi plus longtemps.

Je marcherai les yeux fixés sur mes pensées,
Sans rien voir au dehors, sans entendre aucun bruit,
Seul, inconnu, le dos courbé, les mains croisées,
Triste, et le jour pour moi sera comme la nuit.

Je ne regarderai ni l'or du soir qui tombe,
Ni les voiles au loin descendant vers Harfleur,
Et quand j'arriverai, je mettrai sur ta tombe
Un bouquet de houx vert et de bruyère en fleur.""",
}


def corpus(nom):
    """Texte d'un corpus : "phrases", "comptine", "meteo", "fable", "poeme", ou "tout" (tous réunis)."""
    if nom == "tout":
        return "\n".join(CORPUS.values())
    if nom not in CORPUS:
        raise ValueError(f"Corpus inconnu : {nom!r}. Corpus disponibles : {', '.join(CORPUS)}, tout.")
    return CORPUS[nom]


_ELISION = re.compile(r"^(c|d|j|l|m|n|s|t|qu|jusqu|lorsqu|puisqu|quoiqu)'(.+)$")
_JETON = re.compile(r"[^\W_]+(?:['-][^\W_]+)*|[.!?]")
_FINS = {".", "!", "?"}


def decouper(texte):
    """Découpe un texte en jetons : mots en minuscules et signes de fin de phrase (. ! ?)."""
    texte = re.sub(r"[’‘`ʼ]", "'", texte.lower()).replace("…", ".")
    jetons = []
    for mot in _JETON.findall(texte):
        elision = _ELISION.match(mot)
        while elision:
            jetons.append(elision.group(1) + "'")
            mot = elision.group(2)
            elision = _ELISION.match(mot)
        jetons.append(mot)
    return jetons


def _mettre_en_forme(jetons):
    texte = ""
    debut_phrase = True
    for j in jetons:
        if j in _FINS:
            texte += j
            debut_phrase = True
            continue
        mot = j[0].upper() + j[1:] if debut_phrase else j
        texte += mot if (not texte or texte.endswith("'")) else " " + mot
        debut_phrase = False
    return texte


class ModeleDeLangue:
    """Modèle n-gramme : le jeton suivant est tiré au hasard d'après les n - 1 jetons précédents."""

    def __init__(self, texte, n=2):
        if n < 2:
            raise ValueError("n doit valoir au moins 2 (2 = bigramme).")
        self.n = n
        self.jetons = decouper(texte)
        if len(self.jetons) < n:
            raise ValueError("Le texte est trop court pour construire le modèle.")
        self.table = {}
        for i in range(len(self.jetons) - n + 1):
            contexte = tuple(self.jetons[i:i + n - 1])
            suivant = self.jetons[i + n - 1]
            compte = self.table.setdefault(contexte, {})
            compte[suivant] = compte.get(suivant, 0) + 1

    def __repr__(self):
        nom = "bigramme" if self.n == 2 else f"{self.n}-gramme"
        return (f"Modèle {nom} : {len(self.jetons)} jetons dans le corpus, {len(set(self.jetons))} jetons différents, "
                f"{len(self.table)} contextes de {self.n - 1} jeton(s).")

    def _contexte(self, mots):
        jetons = decouper(" ".join(mots))  # suivants("le", "chat") ou suivants("le chat")
        if len(jetons) < self.n - 1:
            raise ValueError(f"Il faut donner au moins {self.n - 1} mot(s) de contexte.")
        return tuple(jetons[-(self.n - 1):])

    def suivants(self, *mots):
        """Affiche les jetons qui peuvent suivre un contexte, avec leurs probabilités."""
        contexte = self._contexte(mots)
        compte = self.table.get(contexte)
        print(f"Après « {' '.join(contexte)} » :")
        if not compte:
            print("  aucun jeton : ce contexte n'apparaît pas (ou seulement à la fin) dans le corpus.")
            return None
        total = sum(compte.values())
        for mot, k in sorted(compte.items(), key=lambda e: -e[1]):
            print(f"  {mot:<15} {k} fois sur {total}  → {_pourcentage(k, total):>5}  {'█' * round(20 * k / total)}")
        return None

    def probabilite(self, phrase):
        """Probabilité que le modèle génère exactement ce texte, à partir de ses premiers mots."""
        jetons = decouper(phrase)
        p = 1.0
        for i in range(self.n - 1, len(jetons)):
            compte = self.table.get(tuple(jetons[i - self.n + 1:i]), {})
            total = sum(compte.values())
            p *= compte.get(jetons[i], 0) / total if total else 0
        return p

    def generer(self, debut=None, longueur=25, graine=None):
        """Génère un texte jeton par jeton, en tirant au hasard selon les probabilités du modèle."""
        hasard = _random.Random(graine)
        if debut is None:
            debuts = [c for c in self.table if c[0] not in _FINS]
            jetons = list(hasard.choice(debuts))
        else:
            jetons = decouper(debut)
            if len(jetons) < self.n - 1:
                raise ValueError(f"Le début doit contenir au moins {self.n - 1} mot(s).")
        while len(jetons) < longueur or jetons[-1].endswith("'"):  # pas de « l' » tout à la fin
            compte = self.table.get(tuple(jetons[-(self.n - 1):]))
            if not compte:
                break  # Contexte inconnu, ou seulement à la toute fin du corpus.
            mots = list(compte)
            jetons.append(hasard.choices(mots, weights=[compte[m] for m in mots])[0])
        return _mettre_en_forme(jetons)


def bigramme(texte):
    """Modèle bigramme construit sur un texte : le mot suivant ne dépend que du mot précédent."""
    return ModeleDeLangue(texte, 2)


def ngramme(texte, n=3):
    """Modèle n-gramme : le mot suivant dépend des n - 1 mots précédents."""
    return ModeleDeLangue(texte, n)


# =============================================================================================
# IA générative : images par débruitage (un tout petit « modèle de diffusion »)
# =============================================================================================

def _vers_interne(image):
    """Pixels de 0 à 16 → valeurs de -1 à 1 (le bruit est centré sur 0)."""
    return np.asarray(image, dtype=float).reshape(-1, 64) / 8 - 1


def _vers_pixels(z):
    return (np.asarray(z) + 1) * 8


def _melanger(z, bruit, niveau):
    """Mélange image et bruit : niveau 0 = image intacte, niveau 1 = bruit pur."""
    return (1 - niveau) * z + niveau * bruit


def bruiter(image, niveau=0.5, graine=None):
    """Ajoute du bruit à une image (niveau entre 0 : aucun bruit, et 1 : bruit pur)."""
    if not 0 <= niveau <= 1:
        raise ValueError("Le niveau de bruit doit être compris entre 0 et 1.")
    bruit = np.random.default_rng(graine).standard_normal(64)
    return _vers_pixels(_melanger(_vers_interne(image)[0], bruit, niveau))


def afficher_bruitage(image, niveaux=(0, 0.2, 0.4, 0.6, 0.8, 1), graine=0):
    """Affiche une image de plus en plus bruitée (toujours avec le même bruit)."""
    afficher_images([bruiter(image, n, graine) for n in niveaux], [f"bruit {round(100 * n)} %" for n in niveaux])


class _Debruiteur:
    """Réseau de neurones qui devine l'image d'origine à partir d'une image bruitée,
    du niveau de bruit et du chiffre demandé (la « consigne »)."""

    def __init__(self, neurones=(256,), repetitions=10, graine=0):
        self.neurones = tuple(neurones)
        self.repetitions = repetitions
        self.graine = graine
        self._sk = None

    @staticmethod
    def _entree(z, niveau, chiffre):
        z = np.atleast_2d(z)
        consigne = np.zeros((len(z), 10))
        if chiffre is not None:
            consigne[:, int(chiffre)] = 1
        return np.hstack([z, np.full((len(z), 1), niveau), consigne])

    def entrainer(self, donnees):
        """Apprentissage : on bruite les images à des niveaux au hasard, le réseau apprend à retrouver l'original."""
        from sklearn.neural_network import MLPRegressor
        if not getattr(donnees, "images", False):
            raise ValueError('Le débruiteur s\'entraîne sur des images : utilisez charger("chiffres").')
        rng = np.random.default_rng(self.graine)
        propres = _vers_interne(donnees.X)
        chiffres = np.array([int(c) for c in donnees.y])
        entrees, cibles = [], []
        for _ in range(self.repetitions):
            niveaux = rng.uniform(0.05, 1, len(propres))
            bruitees = _melanger(propres, rng.standard_normal(propres.shape), niveaux[:, None])
            consigne = np.zeros((len(propres), 10))
            avec = rng.uniform(size=len(propres)) > 0.1  # 10 % sans consigne : il sait aussi générer « n'importe quel chiffre »
            consigne[np.flatnonzero(avec), chiffres[avec]] = 1
            entrees.append(np.hstack([bruitees, niveaux[:, None], consigne]))
            cibles.append(propres)
        X, Y = np.vstack(entrees), np.vstack(cibles)
        debut = time.perf_counter()
        print(f"Entraînement sur {len(X)} images bruitées… (cela peut prendre une minute)")
        self._sk = MLPRegressor(hidden_layer_sizes=self.neurones, max_iter=60, n_iter_no_change=60, batch_size=200,
                                learning_rate_init=1e-3, random_state=self.graine).fit(X, Y)
        print(f"Débruiteur entraîné en {time.perf_counter() - debut:.0f} s.")

    def _verifier(self):
        if self._sk is None:
            raise RuntimeError("Le débruiteur n'est pas encore entraîné : utilisez d.entrainer(images).")

    def debruiter(self, image_bruitee, niveau, chiffre=None):
        """L'image d'origine devinée par le réseau, à partir d'une image bruitée."""
        self._verifier()
        z = _vers_interne(image_bruitee)
        return _vers_pixels(np.clip(self._sk.predict(self._entree(z, niveau, chiffre))[0], -1, 1))

    def _generer(self, chiffre, etapes, rng):
        """Images bruitées de chaque étape (de 0 : bruit pur, à etapes : résultat), et images devinées."""
        z = rng.standard_normal(64)
        niveaux = np.linspace(1, 0, etapes + 1)
        trajet, devinees = [z], []
        for t, suivant in zip(niveaux[:-1], niveaux[1:]):
            # 1. Le réseau devine l'image sans bruit ; 2. on la bruite à nouveau, un peu moins.
            devine = np.clip(self._sk.predict(self._entree(z, t, chiffre))[0], -1, 1)
            z = _melanger(devine, rng.standard_normal(64), suivant)
            trajet.append(z)
            devinees.append(devine)
        return [_vers_pixels(e) for e in trajet], [_vers_pixels(e) for e in devinees]

    def generer(self, chiffre=None, etapes=10, graine=None, afficher=True):
        """Génère une image : on part d'un bruit pur, puis on enlève le bruit étape par étape."""
        self._verifier()
        if chiffre is not None and int(chiffre) not in range(10):
            raise ValueError("chiffre doit être un entier de 0 à 9 (ou None : sans consigne).")
        trajet, devinees = self._generer(chiffre, etapes, np.random.default_rng(graine))
        if afficher:
            # Ligne du haut : l'image de chaque étape ; ligne du bas : ce que le réseau devine à partir d'elle.
            montrees = sorted(set(np.linspace(0, etapes - 1, min(etapes, 5)).round().astype(int)))
            niveaux = np.linspace(1, 0, etapes + 1)
            haut = [trajet[k] for k in montrees] + [trajet[-1]]
            bas = [devinees[k] for k in montrees] + [None]
            titres = ([f"étape {k} : bruit {round(100 * niveaux[k])} %" for k in montrees] + ["résultat"]
                      + ["devinée" for _ in montrees] + [""])
            afficher_images(haut + bas, titres, colonnes=len(haut), taille=1.6)
        return trajet[-1]

    def generer_plusieurs(self, chiffre=None, nombre=8, etapes=10, graine=None):
        """Génère plusieurs images avec la même consigne : chacune part d'un bruit différent."""
        self._verifier()
        rng = np.random.default_rng(graine)
        images = [self._generer(chiffre, etapes, rng)[0][-1] for _ in range(nombre)]
        consigne = "sans consigne" if chiffre is None else f"consigne : « {chiffre} »"
        print(f"{nombre} images générées ({consigne}).")
        afficher_images(images)
        return images


def debruiteur(neurones=(256,), repetitions=10, graine=0):
    """Un débruiteur (réseau de neurones) pour générer des images de chiffres par débruitage."""
    return _Debruiteur(neurones, repetitions, graine)
