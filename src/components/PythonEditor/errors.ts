import type {PythonError} from './protocol';

/**
 * Explications en français des erreurs Python les plus fréquentes chez les élèves.
 * Le message d'origine (en anglais) reste affiché : c'est celui qu'ils retrouveront ailleurs.
 */
const EXPLANATIONS: Record<string, string> = {
  IndentationError:
    'Le décalage des lignes (indentation) n’est pas correct : après une ligne terminée par « : », le bloc doit être décalé de 4 espaces, et toutes ses lignes alignées.',
  TabError: 'Tabulations et espaces sont mélangés dans l’indentation : utilisez uniquement des espaces.',
  SyntaxError:
    'Python ne comprend pas cette ligne. Vérifiez les parenthèses et les guillemets (ouverts puis fermés), et les « : » à la fin des lignes if, for, while et def.',
  NameError:
    'Ce nom (variable ou fonction) n’existe pas à cet endroit : vérifiez son orthographe (majuscules comprises) et qu’il est défini avant d’être utilisé.',
  TypeError:
    'Une opération reçoit une valeur d’un type qui ne convient pas (par exemple ajouter un texte et un nombre), ou une fonction n’a pas reçu le bon nombre de paramètres.',
  ValueError: 'La valeur a le bon type, mais elle n’est pas acceptée (par exemple int("bonjour")).',
  ZeroDivisionError: 'Division par zéro : vérifiez la valeur du diviseur.',
  IndexError: 'L’indice demandé dépasse la longueur de la liste ou de la chaîne (le premier indice est 0).',
  KeyError: 'Cette clé n’existe pas dans le dictionnaire.',
  AttributeError: 'Cette valeur n’a pas la méthode ou l’attribut demandé : vérifiez son orthographe et le type de la valeur.',
  RecursionError: 'La fonction s’appelle elle-même sans fin : vérifiez le cas de base de la récursivité.',
  EOFError:
    'Le programme attend une saisie (input), mais il n’y a plus de valeur à lire : ajoutez une valeur par ligne dans la zone « Entrées ».',
  ModuleNotFoundError: 'Ce module n’est pas disponible dans l’éditeur du site (seule la bibliothèque standard de Python l’est).',
  AssertionError: 'Une assertion (assert) est fausse : la condition vérifiée n’est pas respectée.',
  OverflowError: 'Le nombre obtenu est trop grand pour être représenté.',
};

/** Explication en français de l'erreur, en remontant aux classes parentes si besoin. */
export function explainError(error: PythonError): string | undefined {
  for (const name of [error.type, ...error.bases]) {
    const explanation = EXPLANATIONS[name];
    if (explanation) return explanation;
  }
  return undefined;
}
