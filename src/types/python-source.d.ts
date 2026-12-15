// Fichiers Python importés comme texte (règle webpack ajoutée par src/plugins/pyodide).
declare module '*.py' {
  const source: string;
  export default source;
}
