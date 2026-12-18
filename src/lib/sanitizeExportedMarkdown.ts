const LINE_BREAK_TAG = /<br\s*\/?>/gi;
// `&amp;` et `&lt;` sont produits par ce filtre lui-même. Les laisser tels
// quels garde le filtre idempotent.
const ENTITY_START = /&(?!(?:amp|lt);)(?=#|[a-z][a-z0-9]*;)/gi;
// Les navigateurs ignorent tabulations, retours à la ligne et caractères de
// contrôle dans un href, et le markdown y retire les antislashs d'échappement.
// La détection d'un schéma les ignore donc aussi.
const SCHEME_BEFORE_COLON = /([a-z0-9+.\-\\\u0000-\u001f\u007f]+):/gi;
const DANGEROUS_SCHEMES = new Set([
  "javascript",
  "vbscript",
  "livescript",
  "data",
  "file",
]);

function breakDangerousScheme(all: string, token: string): string {
  const scheme = token.replace(/[\\\u0000-\u001f\u007f]/g, "").toLowerCase();
  return DANGEROUS_SCHEMES.has(scheme) ? `${token} :` : all;
}

/**
 * Markdown saisi par un membre et publié sur le site beta.gouv.fr, dont le
 * rendu n'est pas maîtrisé ici. Aucune balise n'y est conservée, aucune entité
 * n'y est décodée, et aucun schéma d'URL exécutable n'y reste valide. Les `<br>`
 * deviennent des sauts de ligne markdown.
 *
 * Le filtre travaille sur le texte entier, sans chercher les liens. Les
 * variantes de syntaxe d'un moteur markdown à l'autre ne peuvent donc pas le
 * contourner.
 */
export function sanitizeExportedMarkdown(markdown: string): string {
  return markdown
    .replace(LINE_BREAK_TAG, "  \n")
    .replace(ENTITY_START, "&amp;")
    .replace(/</g, "&lt;")
    .replace(SCHEME_BEFORE_COLON, breakDangerousScheme);
}
