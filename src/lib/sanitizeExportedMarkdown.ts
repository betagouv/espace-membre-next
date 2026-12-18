const LINE_BREAK_TAG = /<br\s*\/?>/gi;
const URL_SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const ALLOWED_SCHEMES = new Set(["http", "https", "mailto"]);

// Les navigateurs décodent les entités et ignorent blancs et caractères de
// contrôle dans un href : un schéma peut s'y cacher derrière l'un ou l'autre.
function normalizeLinkTarget(target: string): string {
  return target
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&colon;/gi, ":")
    .replace(/&(tab|newline);/gi, "")
    .replace(/[\u0000- \u007f]/g, "");
}

function isSafeLinkTarget(target: string): boolean {
  const scheme = URL_SCHEME.exec(normalizeLinkTarget(target));
  return !scheme || ALLOWED_SCHEMES.has(scheme[1].toLowerCase());
}

/**
 * Markdown saisi par un membre et publié sur le site beta.gouv.fr, dont le
 * rendu n'est pas maîtrisé ici. Aucune balise n'y est conservée, ni aucun lien
 * hors http(s) et mailto. Les `<br>` deviennent des sauts de ligne markdown.
 */
export function sanitizeExportedMarkdown(markdown: string): string {
  const keepIfSafe = (all: string, prefix: string, target: string) =>
    isSafeLinkTarget(target) ? all : `${prefix}#`;

  return markdown
    .replace(LINE_BREAK_TAG, "  \n")
    .replace(/</g, "&lt;")
    .replace(/(\]\(\s*)([^\s)]*)/g, keepIfSafe)
    .replace(/^( {0,3}\[[^\]\n]+\]:[ \t]*)(\S+)/gm, keepIfSafe);
}
