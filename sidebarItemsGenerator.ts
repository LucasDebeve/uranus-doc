import type {Options as DocsOptions} from '@docusaurus/plugin-content-docs';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

type Generator = NonNullable<DocsOptions['sidebarItemsGenerator']>;
type Item = Awaited<ReturnType<Generator>>[number];

const dirOf = (id: string) => id.slice(0, Math.max(0, id.lastIndexOf('/')));

/**
 * Donne à chaque page d'index de dossier (`generated-index` sans `slug`) l'adresse du dossier
 * lui-même, par ex. /nsi/premiere/python/variables-op-fonctions au lieu de /category/<titre>.
 * Ainsi un lien vers un dossier (ex. `doc` dans src/data/progression.ts) suit le chemin dans docs/.
 * Un `slug` écrit dans un _category_.json reste prioritaire.
 *
 * Le dossier d'une catégorie est déduit de ses pages : le dossier d'une page directe,
 * sinon le dossier parent d'une sous-catégorie.
 */
function withFolderSlugs(items: Item[]): {items: Item[]; dir?: string} {
  let dir: string | undefined;
  const out = items.map((item) => {
    if (item.type === 'doc') {
      dir ??= dirOf(item.id);
      return item;
    }
    if (item.type !== 'category') return item;
    const inner = withFolderSlugs(item.items);
    if (inner.dir !== undefined) dir ??= dirOf(inner.dir);
    const link =
      item.link?.type === 'generated-index' && !item.link.slug && inner.dir
        ? {...item.link, slug: `/${inner.dir}`}
        : item.link;
    return {...item, items: inner.items, link};
  });
  return {items: out, dir};
}

const sidebarItemsGenerator: Generator = async ({defaultSidebarItemsGenerator, ...args}) =>
  withFolderSlugs(await defaultSidebarItemsGenerator(args)).items;

export default sidebarItemsGenerator;
