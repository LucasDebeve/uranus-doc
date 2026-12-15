/**
 * Éditeur de code (CodeMirror 6), chargé à la demande par le composant PythonEditor :
 * les pages sans éditeur ne le téléchargent pas.
 *
 * Les couleurs viennent de variables CSS (styles.module.css) : l'éditeur suit le thème clair/sombre.
 */
import {closeBrackets, closeBracketsKeymap} from '@codemirror/autocomplete';
import {defaultKeymap, history, historyKeymap, indentWithTab} from '@codemirror/commands';
import {python} from '@codemirror/lang-python';
import {bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting} from '@codemirror/language';
import {EditorState, Prec, StateEffect, StateField} from '@codemirror/state';
import {
  Decoration,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import {tags as t} from '@lezer/highlight';

export type EditorOptions = {
  parent: HTMLElement;
  doc: string;
  readOnly: boolean;
  lineNumbers: boolean;
  /** Nom accessible de la zone de code. */
  label: string;
  /** id de l'élément qui décrit l'éditeur (raccourcis clavier). */
  describedBy: string;
  onChange: (code: string) => void;
  /** Ctrl/Cmd + Entrée. */
  onRun: () => void;
  onFocus: () => void;
};

export type EditorHandle = {
  getCode: () => string;
  /** Remplace le code ; annulable avec Ctrl/Cmd + Z. */
  setCode: (code: string) => void;
  /** Surligne la ligne d'une erreur (null : retire le surlignage). */
  showErrorLine: (line: number | null) => void;
  /** Place le curseur au début de la ligne (si elle existe) et donne le focus à l'éditeur. */
  goToLine: (line: number) => void;
  focus: () => void;
  destroy: () => void;
};

/* ---------- Ligne en erreur ---------- */

const setErrorLine = StateEffect.define<number | null>();
const errorLineDecoration = Decoration.line({class: 'cm-uranus-error-line'});

const errorLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    // Le surlignage disparaît dès que l'élève modifie son code.
    let next = transaction.docChanged ? Decoration.none : decorations;
    for (const effect of transaction.effects) {
      if (!effect.is(setErrorLine)) continue;
      const line = effect.value;
      next =
        line !== null && line >= 1 && line <= transaction.state.doc.lines
          ? Decoration.set([errorLineDecoration.range(transaction.state.doc.line(line).from)])
          : Decoration.none;
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

/* ---------- Apparence ---------- */

const highlightStyle = HighlightStyle.define([
  {tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword, t.operatorKeyword], color: 'var(--py-keyword)'},
  {tag: [t.string, t.special(t.string)], color: 'var(--py-string)'},
  {tag: [t.number, t.bool, t.null], color: 'var(--py-number)'},
  {tag: t.comment, color: 'var(--py-comment)', fontStyle: 'italic'},
  {tag: [t.function(t.definition(t.variableName)), t.function(t.variableName)], color: 'var(--py-function)'},
  {tag: [t.definition(t.className), t.className], color: 'var(--py-class)'},
  {tag: [t.standard(t.variableName), t.self], color: 'var(--py-builtin)'},
  {tag: [t.operator, t.punctuation], color: 'var(--py-operator)'},
]);

const theme = EditorView.theme({
  '&': {
    backgroundColor: 'var(--py-bg)',
    color: 'var(--py-text)',
    fontSize: 'var(--ifm-code-font-size)',
  },
  // L'anneau de focus est dessiné par le cadre du composant (:focus-within).
  '&.cm-focused': {outline: 'none'},
  '.cm-scroller': {
    fontFamily: 'var(--ifm-font-family-monospace)',
    lineHeight: '1.6',
    maxHeight: 'var(--py-max-height, none)',
    overflow: 'auto',
  },
  '.cm-content': {padding: '0.75rem 0', caretColor: 'var(--py-caret)'},
  '.cm-line': {padding: '0 1rem 0 0.75rem'},
  '.cm-gutters': {
    backgroundColor: 'var(--py-gutter-bg)',
    color: 'var(--py-gutter-text)',
    borderRight: '1px solid var(--py-border)',
  },
  '.cm-lineNumbers .cm-gutterElement': {padding: '0 0.6rem 0 0.75rem', minWidth: '2.5ch'},
  '.cm-activeLine': {backgroundColor: 'var(--py-active-line)'},
  '.cm-activeLineGutter': {backgroundColor: 'var(--py-active-line)', color: 'var(--py-text)'},
  '.cm-cursor': {borderLeftColor: 'var(--py-caret)', borderLeftWidth: '2px'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--py-selection) !important',
  },
  '.cm-matchingBracket': {backgroundColor: 'var(--py-bracket)', outline: '1px solid var(--py-bracket-border)'},
  '.cm-uranus-error-line': {backgroundColor: 'var(--py-error-line)', boxShadow: 'inset 3px 0 0 var(--py-error)'},
});

/* ---------- Création ---------- */

export function createEditor(options: EditorOptions): EditorHandle {
  const view = new EditorView({
    parent: options.parent,
    state: EditorState.create({
      doc: options.doc,
      extensions: [
        // En premier : Ctrl/Cmd + Entrée exécute au lieu d'insérer une ligne (Ctrl accepté aussi sur Mac).
        Prec.highest(
          keymap.of(
            ['Mod-Enter', 'Ctrl-Enter'].map((key) => ({key, preventDefault: true, run: () => (options.onRun(), true)})),
          ),
        ),
        options.lineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : [],
        history(),
        drawSelection(),
        highlightActiveLine(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        python(),
        syntaxHighlighting(highlightStyle),
        indentUnit.of('    '),
        EditorState.tabSize.of(4),
        EditorState.readOnly.of(options.readOnly),
        // Tab indente ; Échap puis Tab sort de l'éditeur (comportement intégré à CodeMirror).
        keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
        errorLineField,
        theme,
        EditorView.contentAttributes.of({'aria-label': options.label, 'aria-describedby': options.describedBy}),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) options.onChange(update.state.doc.toString());
          if (update.focusChanged && update.view.hasFocus) options.onFocus();
        }),
      ],
    }),
  });

  return {
    getCode: () => view.state.doc.toString(),
    setCode: (code) => view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: code}, userEvent: 'input.reset'}),
    showErrorLine: (line) => {
      const effects: StateEffect<unknown>[] = [setErrorLine.of(line)];
      if (line !== null && line >= 1 && line <= view.state.doc.lines) {
        effects.push(EditorView.scrollIntoView(view.state.doc.line(line).from, {y: 'nearest'}));
      }
      view.dispatch({effects});
    },
    goToLine: (line) => {
      if (line >= 1 && line <= view.state.doc.lines) {
        const {from} = view.state.doc.line(line);
        view.dispatch({selection: {anchor: from}, effects: EditorView.scrollIntoView(from, {y: 'center'})});
      }
      view.focus();
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
