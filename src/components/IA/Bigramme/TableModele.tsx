import React, {useDeferredValue, useId, useState, type ReactNode} from 'react';
import type {BigramModel} from './modele';
import styles from './styles.module.css';

/** Au-delà, une recherche est proposée pour retrouver un mot dans le tableau. */
const SEARCH_FROM_WORDS = 12;

/**
 * Le modèle lui-même : pour chaque mot du corpus, les mots qui le suivent et combien de fois.
 * C'est le tableau que les élèves peuvent construire à la main.
 */
export default function TableModele({model}: {model: BigramModel}): ReactNode {
  const [search, setSearch] = useState('');
  const query = useDeferredValue(search.trim().toLowerCase());
  const searchId = useId();
  const words = query ? model.words.filter((word) => word.includes(query)) : model.words;

  return (
    <>
      {model.words.length >= SEARCH_FROM_WORDS && (
        <div className={styles.search}>
          <label htmlFor={searchId}>Chercher un mot</label>
          <input
            id={searchId}
            type="search"
            className={styles.field}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      )}

      {/* Focusable : le tableau défile au clavier quand il est long. */}
      <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Tableau des mots suivants">
        <table className={styles.table}>
          <caption className={styles.visuallyHidden}>
            Pour chaque mot du corpus, les mots qui le suivent et le nombre de fois où ils le suivent.
          </caption>
          <thead>
            <tr>
              <th scope="col">Mot</th>
              <th scope="col">Mots qui le suivent dans le corpus</th>
            </tr>
          </thead>
          <tbody>
            {words.map((word) => {
              const successors = model.successors.get(word) ?? [];
              return (
                <tr key={word}>
                  <th scope="row" className={styles.tableWord}>
                    {word}
                  </th>
                  <td>
                    {successors.length === 0 ? (
                      <span className={styles.muted}>aucun (dernier mot du corpus)</span>
                    ) : (
                      <ul className={styles.chips}>
                        {successors.map((successor) => (
                          <li key={successor.word} className={styles.chip}>
                            <span className={styles.chipWord}>{successor.word}</span>
                            <span className={styles.chipFreq} aria-hidden="true">
                              {successor.count}/{successor.total}
                            </span>
                            <span className={styles.visuallyHidden}>
                              {' '}
                              : {successor.count} fois sur {successor.total}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {words.length === 0 && <p className={styles.empty}>Aucun mot ne contient « {search.trim()} ».</p>}
      </div>
    </>
  );
}
