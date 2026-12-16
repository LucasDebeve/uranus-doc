import React, {useId, useMemo, useRef, useState, type ReactNode} from 'react';
import clsx from 'clsx';
import {trainerStyles as s} from '@site/src/components/Entraineurs/core/Entraineur';
import {CORPUS, CORPUS_IDS, type Corpus, type CorpusId} from './corpus';
import {
  buildModel,
  createRandom,
  describeLikelihood,
  displayTokens,
  draw,
  formatText,
  isSentenceEnd,
  likelihood,
  tokenize,
  type BigramModel,
} from './modele';
import TableModele from './TableModele';
import Tirage, {Word, type DrawInfo} from './Tirage';
import styles from './styles.module.css';

export type BigrammeProps = {
  /**
   * Corpus proposés, dans l'ordre : identifiants des corpus du site (`'phrases'`, `'comptine'`,
   * `'meteo'`, `'fable'`, `'poeme'`) ou textes de l'enseignant (`{titre: '…', texte: '…'}`).
   * Par défaut : tous les corpus du site.
   */
  corpus?: readonly (CorpusId | Corpus)[];
  /** Propose « Mon texte » : l'élève écrit ou colle son propre corpus. Par défaut : true. */
  libre?: boolean;
  /**
   * Graine du hasard : avec la même graine, toute la classe obtient les mêmes tirages (pratique
   * pour corriger ensemble). Par défaut : aucune, chaque tirage est différent.
   */
  graine?: number;
  /** Nombre maximal de jetons d'un texte généré. Par défaut : 30. */
  longueurMax?: number;
};

/** Textes générés gardés pour comparaison. */
const HISTORY_SIZE = 6;
const CUSTOM = 'libre';
const MAX_CUSTOM_LENGTH = 20_000;

type Generation = {tokens: string[]; draw: DrawInfo | null};

type Archived = {id: number; corpus: string; text: string; likelihood: string};

/** Texte généré de départ pour un corpus : son premier mot, en attente du suivant. */
function startFrom(model: BigramModel, word = model.words.find((w) => !isSentenceEnd(w))): Generation {
  return {tokens: word ? [word] : [], draw: null};
}

function Step({number, title, children}: {number: number; title: string; children?: ReactNode}): ReactNode {
  const id = useId();
  return (
    <section className={styles.step} aria-labelledby={id}>
      <h4 className={styles.stepTitle} id={id}>
        <span className={styles.stepNumber} aria-hidden="true">
          {number}
        </span>
        <span className={styles.visuallyHidden}>Étape {number} : </span>
        {title}
      </h4>
      {children}
    </section>
  );
}

/**
 * Modèle bigramme : construit à partir d'un corpus le tableau des mots qui suivent chaque mot,
 * puis génère un texte mot par mot en tirant au sort chaque mot suivant selon ces fréquences.
 *
 * Usage minimal dans un .mdx : <Bigramme />
 */
export default function Bigramme({
  corpus = CORPUS_IDS,
  libre = true,
  graine,
  longueurMax = 30,
}: BigrammeProps): ReactNode {
  const options = useMemo(() => corpus.map((entry) => (typeof entry === 'string' ? CORPUS[entry] : entry)), [corpus]);
  const [selected, setSelected] = useState<number | typeof CUSTOM>(options.length > 0 ? 0 : CUSTOM);
  const [customText, setCustomText] = useState('');
  const current: Corpus | null = selected === CUSTOM ? null : (options[selected] ?? null);
  const text = current ? current.texte : customText;
  const corpusTitle = current?.titre ?? 'Mon texte';

  const model = useMemo(() => buildModel(tokenize(text)), [text]);
  const [generation, setGeneration] = useState<Generation>(() => startFrom(model));
  const [history, setHistory] = useState<Archived[]>([]);
  const [showTokens, setShowTokens] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const random = useRef<(() => number) | null>(null);
  const counter = useRef(0);

  const titleId = useId();
  const radioName = useId();
  const customId = useId();
  const tokensId = useId();
  const startId = useId();

  const {tokens} = generation;
  const lastWord = tokens.at(-1);
  const canContinue = lastWord !== undefined && (model.successors.get(lastWord)?.length ?? 0) > 0;
  const full = tokens.length >= longueurMax;
  const startWords = useMemo(
    () => model.words.filter((word) => !isSentenceEnd(word)).sort((a, b) => a.localeCompare(b, 'fr')),
    [model],
  );
  const tooShort = model.tokens.length < 2;

  /** Hasard partagé par toutes les générations d'un même corpus (reproductible avec une graine). */
  const nextRandom = () => {
    random.current ??= createRandom(graine);
    return random.current();
  };

  /** Garde le texte en cours dans la liste « Textes générés » (s'il a été prolongé). */
  const archive = () => {
    if (tokens.length < 2) return;
    const entry: Archived = {
      id: ++counter.current,
      corpus: corpusTitle,
      text: formatText(tokens),
      likelihood: describeLikelihood(likelihood(model, tokens)),
    };
    setHistory((previous) => [entry, ...previous].slice(0, HISTORY_SIZE));
  };

  const chooseCorpus = (value: number | typeof CUSTOM) => {
    archive();
    setSelected(value);
    const nextText = value === CUSTOM ? customText : (options[value]?.texte ?? '');
    setGeneration(startFrom(buildModel(tokenize(nextText))));
    random.current = null; // Même graine, même suite de tirages pour chaque corpus.
    setAnnouncement('');
  };

  const editCustomText = (value: string) => {
    setCustomText(value);
    setGeneration(startFrom(buildModel(tokenize(value))));
  };

  const chooseStart = (word: string) => {
    archive();
    setGeneration(startFrom(model, word));
    setAnnouncement('');
  };

  const restart = () => {
    archive();
    setGeneration(startFrom(model, tokens[0]));
    setAnnouncement('Nouveau texte : il repart du premier mot.');
  };

  /** Ajoute des mots tirés au sort, jusqu'à ce que `stop` le demande ou que le modèle soit bloqué. */
  const generate = (stop: (word: string, added: number) => boolean) => {
    const next = [...tokens];
    let lastDraw: DrawInfo | null = generation.draw;
    let added = 0;
    while (next.length < longueurMax) {
      const from = next[next.length - 1];
      const successors = model.successors.get(from) ?? [];
      if (successors.length === 0) {
        lastDraw = {id: ++counter.current, from, successors, random: null, chosen: null};
        break;
      }
      const value = nextRandom();
      const chosen = draw(successors, value);
      next.push(chosen.word);
      added++;
      lastDraw = {id: ++counter.current, from, successors, random: value, chosen: chosen.word};
      if (stop(chosen.word, added)) break;
    }
    setGeneration({tokens: next, draw: lastDraw});

    const chosen = lastDraw?.chosen;
    if (added === 1 && chosen) {
      const successor = lastDraw!.successors.find((candidate) => candidate.word === chosen)!;
      setAnnouncement(`Mot tiré : ${chosen} (${successor.count} fois sur ${successor.total}). Texte : ${formatText(next)}`);
    } else if (added > 1) {
      setAnnouncement(`Texte généré : ${formatText(next)}`);
    } else {
      setAnnouncement(`${next[next.length - 1]} n’est jamais suivi d’un autre mot : le modèle ne peut pas continuer.`);
    }
  };

  const nextWord = () => generate(() => true);
  const wholeSentence = () => generate((word) => isSentenceEnd(word));

  const likelihoodText = describeLikelihood(likelihood(model, tokens));
  const display = displayTokens(tokens);

  return (
    <section className={clsx(s.trainer, styles.bigramme)} aria-labelledby={titleId} data-pdf="masquer">
      <header className={s.header}>
        <p className={s.kicker}>IA générative</p>
        <h3 className={s.title} id={titleId}>
          Modèle bigramme
        </h3>
      </header>

      <div className={styles.content}>
        <p className={styles.intro}>
          Un modèle bigramme écrit un texte <strong>mot par mot</strong>. Pour choisir le mot suivant, il ne regarde que le
          mot précédent, et tire au sort parmi les mots qui l’ont suivi dans un texte d’entraînement : le{' '}
          <strong>corpus</strong>.
        </p>

        {/* ---------- 1. Corpus ---------- */}
        <Step number={1} title="Le corpus : le texte d’entraînement">
          <fieldset className={styles.corpusPicker}>
            <legend className={styles.visuallyHidden}>Choisir un corpus</legend>
            {options.map((option, index) => (
              <label key={index} className={styles.corpusOption}>
                <input
                  type="radio"
                  name={radioName}
                  checked={selected === index}
                  onChange={() => chooseCorpus(index)}
                />
                <span className={styles.corpusTitle}>{option.titre}</span>
                {option.source && <span className={styles.corpusSource}>{option.source}</span>}
              </label>
            ))}
            {libre && (
              <label className={styles.corpusOption}>
                <input type="radio" name={radioName} checked={selected === CUSTOM} onChange={() => chooseCorpus(CUSTOM)} />
                <span className={styles.corpusTitle}>Mon texte</span>
                <span className={styles.corpusSource}>à écrire ou coller</span>
              </label>
            )}
          </fieldset>

          {selected === CUSTOM ? (
            <>
              <label htmlFor={customId} className={styles.label}>
                Votre corpus
              </label>
              <textarea
                id={customId}
                className={clsx(styles.field, styles.textarea)}
                value={customText}
                onChange={(e) => editCustomText(e.target.value)}
                rows={5}
                maxLength={MAX_CUSTOM_LENGTH}
                placeholder="Écrivez ou collez un texte : plus il est long, plus le modèle a de choix."
              />
            </>
          ) : (
            <blockquote className={styles.corpusText} tabIndex={0} aria-label={`Corpus : ${corpusTitle}`}>
              {text}
            </blockquote>
          )}

          {!tooShort && (
            <div className={styles.tokensBar}>
              <p className={styles.stats}>
                <strong>{model.tokens.length}</strong> jetons, dont <strong>{model.words.length}</strong> différents.
              </p>
              <button
                type="button"
                className={s.secondary}
                aria-expanded={showTokens}
                aria-controls={tokensId}
                onClick={() => setShowTokens((shown) => !shown)}>
                {showTokens ? 'Masquer les jetons' : 'Voir le découpage en jetons'}
              </button>
            </div>
          )}
          <div id={tokensId} hidden={!showTokens || tooShort}>
            <p className={styles.hint}>
              Le texte est découpé en <strong>jetons</strong> : ici, un jeton est un mot ou un signe de fin de phrase (. ! ?).
              Les majuscules et les autres signes sont ignorés.
            </p>
            <ol className={styles.tokens} aria-label="Jetons du corpus">
              {model.tokens.map((token, index) => (
                <li key={index} className={clsx(styles.token, isSentenceEnd(token) && styles.tokenEnd)}>
                  {token}
                </li>
              ))}
            </ol>
          </div>
        </Step>

        {tooShort ? (
          <p className={styles.empty}>Écrivez un corpus d’au moins deux mots pour construire le modèle.</p>
        ) : (
          <>
            {/* ---------- 2. Modèle ---------- */}
            <Step number={2} title="Le modèle : quel mot suit quel mot ?">
              <p className={styles.hint}>
                Pour chaque mot, on compte les mots qui le suivent dans le corpus. « chat 2/3 » se lit : sur les 3 fois où ce mot
                est suivi d’un autre, 2 fois c’est « chat ». Ce tableau est tout ce que le modèle a appris.
              </p>
              <TableModele model={model} />
            </Step>

            {/* ---------- 3. Génération ---------- */}
            <Step number={3} title="Générer un texte">
              <div className={styles.controls}>
                <div className={styles.startField}>
                  <label htmlFor={startId} className={styles.label}>
                    Premier mot
                  </label>
                  <select
                    id={startId}
                    className={styles.field}
                    value={tokens[0] ?? ''}
                    onChange={(e) => chooseStart(e.target.value)}>
                    {startWords.map((word) => (
                      <option key={word} value={word}>
                        {word}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.buttons}>
                  <button type="button" className={s.primary} onClick={nextWord} disabled={!canContinue || full}>
                    Mot suivant
                  </button>
                  <button type="button" className={s.secondary} onClick={wholeSentence} disabled={!canContinue || full}>
                    Jusqu’à la fin de la phrase
                  </button>
                  <button type="button" className={s.secondary} onClick={restart} disabled={tokens.length < 2}>
                    Nouveau texte
                  </button>
                </div>
              </div>

              <p className={styles.generated}>
                <span className={styles.visuallyHidden}>Texte généré : </span>
                {display.map(({text: word, before}, index) => (
                  <React.Fragment key={index}>
                    {before}
                    <span className={clsx(styles.generatedToken, index === display.length - 1 && styles.generatedLast)}>
                      {word}
                    </span>
                  </React.Fragment>
                ))}
                {canContinue && !full && <span className={styles.cursor} aria-hidden="true" />}
              </p>

              {tokens.length > 1 && (
                <p className={styles.likelihood}>
                  <strong>Vraisemblance</strong> de ce texte, à partir de <Word mot={tokens[0]} /> : {likelihoodText}.
                </p>
              )}
              {full && <p className={styles.hint}>Longueur maximale atteinte ({longueurMax} jetons).</p>}

              {generation.draw ? (
                <Tirage draw={generation.draw} />
              ) : (
                <p className={styles.hint}>
                  Cliquez sur « Mot suivant » : le modèle cherche dans son tableau les mots qui suivent{' '}
                  {lastWord ? <Word mot={lastWord} /> : 'le premier mot'}, puis en tire un au sort.
                </p>
              )}
            </Step>
          </>
        )}

        {history.length > 0 && (
          <section className={styles.history} aria-labelledby={`${titleId}-history`}>
            <h4 className={styles.historyTitle} id={`${titleId}-history`}>
              Textes déjà générés
            </h4>
            <ol className={styles.historyList}>
              {history.map((entry) => (
                <li key={entry.id}>
                  <span className={styles.historyText}>{entry.text}</span>
                  <span className={styles.historyMeta}>
                    {entry.corpus} · vraisemblance : {entry.likelihood}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      <p className={styles.visuallyHidden} role="status">
        {announcement}
      </p>
    </section>
  );
}
