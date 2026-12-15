/** Partagé entre le plugin (Node.js) et le composant PythonEditor (navigateur). */
export const PLUGIN_NAME = 'uranus-pyodide';

export type PyodideGlobalData = {
  /** Adresse du dossier de Pyodide sur le site, terminée par « / ». */
  indexURL: string;
  version: string;
};
