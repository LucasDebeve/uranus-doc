import React, { useState } from 'react';
import clsx from 'clsx';
import confetti from 'canvas-confetti';
import Tex from './core/Tex';

/** « 2^32 - 1 » → LaTeX « 2^{32} - 1 » (exposants entre accolades, × pour *). */
const toTex = (label: string) => label.replace(/\^\(?([\w.]+)\)?/g, '^{$1}').replace(/\*/g, '\\times ');
import styles from './QCM.module.css';

type Choice = {
    label: string;
    isCorrect: boolean;
    isEquation?: boolean;
};

export type QCMTheme = 'serieux' | 'ludique';

type QCMProps = {
    question: string;
    choices: Choice[];
    explanation: string;
    /** Thème visuel : « serieux » (sobre) ou « ludique » (coloré, animé, confettis). Par défaut : « ludique ». */
    theme?: QCMTheme;
    /** Mélange l'ordre des réponses à chaque nouvelle tentative. Par défaut : true. */
    shuffleOnRetry?: boolean;
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const SUCCESS_MESSAGES = ['Tout juste !', 'Exact !', 'Bien vu !', 'C’est ça !'];
const FAIL_MESSAGES = ['Pas cette fois.', 'Non, ce n’est pas ça.', 'Raté, essaie encore.'];

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

const shuffle = (indices: number[]) => {
    const result = [...indices];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
};

const launchConfetti = () => {
    const end = Date.now() + 1000;
    // Couleurs de la charte : cyan glacé, orange orbite, sarcelle, bleu nuit.
    const colors = ['#7de3e1', '#ff8b5e', '#0b7285', '#0f1a3c'];

    (function frame() {
        confetti({ particleCount: 2, angle: 60, spread: 55, origin: { x: 0 }, colors });
        confetti({ particleCount: 2, angle: 120, spread: 55, origin: { x: 1 }, colors });
        if (Date.now() < end) {
            requestAnimationFrame(frame);
        }
    })();
};

/**
 * QCM écrit par l'enseignant (une question, des choix, une explication), refaisable à l'infini.
 * Deux thèmes : « serieux » (sobre) et « ludique » (style jeu, confettis).
 */
export const QCM: React.FC<QCMProps> = ({
    question,
    choices,
    explanation,
    theme = 'ludique',
    shuffleOnRetry = true,
}) => {
    const isFun = theme === 'ludique';

    // Ordre d'affichage (identité au premier rendu pour rester compatible avec le rendu serveur).
    const [order, setOrder] = useState<number[]>(() => choices.map((_, i) => i));
    const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
    const [revealed, setRevealed] = useState(false);
    const [attempts, setAttempts] = useState(0);
    const [successes, setSuccesses] = useState(0);
    const [message, setMessage] = useState('');
    // Change à chaque tentative pour rejouer les animations.
    const [round, setRound] = useState(0);

    const answered = selectedIndex !== null;
    const isRight = answered && choices[selectedIndex].isCorrect;

    const handleClick = (index: number) => {
        if (answered) return;
        const correct = choices[index].isCorrect;
        setSelectedIndex(index);
        setAttempts((a) => a + 1);
        if (correct) {
            setSuccesses((s) => s + 1);
            if (isFun) launchConfetti();
        }
        setMessage(
            isFun
                ? pick(correct ? SUCCESS_MESSAGES : FAIL_MESSAGES)
                : correct
                  ? 'Bonne réponse.'
                  : 'Réponse incorrecte.'
        );
    };

    const handleRetry = () => {
        setSelectedIndex(null);
        setRevealed(false);
        setMessage('');
        setRound((r) => r + 1);
        if (shuffleOnRetry && choices.length > 1) {
            setOrder((current) => shuffle(current));
        }
    };

    const showExplanation = isRight || revealed;

    return (
        <div className={clsx(styles.container, isFun ? styles.ludique : styles.serieux)} data-pdf="masquer">
            <div className={styles.header}>
                <p className={styles.title}>
                    {question}
                </p>
                {attempts > 0 && (
                    <span className={styles.score} title="Bonnes réponses / tentatives">
                        {successes} / {attempts}
                    </span>
                )}
            </div>

            <div className={styles.choices} key={round}>
                {order.map((choiceIndex, position) => {
                    const choice = choices[choiceIndex];
                    const isSelected = selectedIndex === choiceIndex;
                    const revealCorrect = revealed && choice.isCorrect;

                    return (
                        <button
                            key={choiceIndex}
                            type="button"
                            onClick={() => handleClick(choiceIndex)}
                            disabled={answered}
                            className={clsx(
                                styles.button,
                                answered && styles.disabled,
                                isSelected && choice.isCorrect && styles.correct,
                                isSelected && !choice.isCorrect && styles.wrong,
                                revealCorrect && !isSelected && styles.revealed
                            )}
                        >
                            <span className={styles.letter} aria-hidden>
                                {LETTERS[position] ?? position + 1}
                            </span>
                            <span className={styles.label}>
                                {choice.isEquation ? <Tex tex={toTex(choice.label)} /> : choice.label}
                            </span>
                        </button>
                    );
                })}
            </div>

            {answered && (
                <div
                    className={clsx(styles.feedback, isRight ? styles.feedbackOk : styles.feedbackKo)}
                    role="status"
                >
                    <span className={styles.message}>{message}</span>
                    <div className={styles.actions}>
                        {!isRight && !revealed && (
                            <button
                                type="button"
                                className={clsx(styles.action, styles.actionSecondary)}
                                onClick={() => setRevealed(true)}
                            >
                                {isFun ? 'Voir la réponse' : 'Afficher la réponse'}
                            </button>
                        )}
                        <button type="button" className={styles.action} onClick={handleRetry}>
                            {isRight ? (isFun ? 'Rejouer' : 'Recommencer') : 'Réessayer'}
                        </button>
                    </div>
                </div>
            )}

            {showExplanation && (
                <div className={styles.explanation}>
                    <strong>Explication :</strong> {explanation}
                </div>
            )}
        </div>
    );
};

export default QCM;
