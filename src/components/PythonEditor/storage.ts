/**
 * Brouillons : le code modifié par l'élève est gardé sur son appareil (localStorage).
 *
 * La clé contient l'adresse de la page et une empreinte du code d'origine : si l'enseignant
 * modifie le code d'origine, les anciens brouillons ne sont plus proposés.
 */
const PREFIX = 'uranus-python';

/** Empreinte courte et stable d'un texte (FNV-1a 32 bits). */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function draftKey(pathname: string, initialCode: string, id?: string): string {
  return `${PREFIX}:${pathname}:${id ?? fingerprint(initialCode)}`;
}

export function readDraft(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // Stockage indisponible (navigation privée stricte…).
  }
}

/** Enregistre le brouillon, ou l'efface s'il est identique au code d'origine. */
export function writeDraft(key: string, code: string, initialCode: string): void {
  try {
    if (code === initialCode) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, code);
  } catch {
    // Stockage plein ou indisponible : le brouillon vaut pour cette visite.
  }
}
