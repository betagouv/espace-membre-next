const LINE_BREAK_TAG = /<br\s*\/?>/gi;
// Gardé entre chevrons, un lien automatique que le moteur du site ne reconnaît
// pas serait lu comme une balise HTML, attributs compris. On le réécrit en lien
// markdown, sans chevrons.
const AUTOLINK = /<((?:https?:\/\/|mailto:)[^\s<>()[\]\\]+)>/gi;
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

// Sans `=` ni guillemet, le contenu d'un lien automatique ne peut pas former
// d'attribut HTML, même lu comme une balise. Seuls ceux-là sont tolérés dans un
// corps déjà publié.
const INERT_AUTOLINK = /<(?:https?:\/\/|mailto:)[^\s<>()[\]\\"'=`]+>/gi;
const CONTROL_AND_BACKSLASH = /[\\\u0000-\u001f\u007f]/g;
const RAW_TAG = /<[a-z!/?]/i;
const LIVE_SCHEME =
  /(?<![a-z0-9+.-])(?:javascript|vbscript|livescript|data|file):/i;

function decodeCodePoint(value: number): string {
  return Number.isInteger(value) && value >= 0 && value <= 0x10ffff
    ? String.fromCodePoint(value)
    : "\ufffd";
}

function decodeSchemeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) =>
      decodeCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);?/g, (_, dec) => decodeCodePoint(parseInt(dec, 10)))
    .replace(/&colon;/gi, ":")
    .replace(/&(?:tab|newline);/gi, "");
}

function breakDangerousScheme(all: string, token: string): string {
  const scheme = token.replace(CONTROL_AND_BACKSLASH, "").toLowerCase();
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
    .replace(AUTOLINK, "[$1]($1)")
    .replace(ENTITY_START, "&amp;")
    .replace(/</g, "&lt;")
    .replace(SCHEME_BEFORE_COLON, breakDangerousScheme);
}

/**
 * Vrai si le markdown porte une balise HTML ou un schéma d'URL exécutable, même
 * masqué par des entités ou des antislashs. Plus étroit que « le filtre le
 * modifierait » : un `<` dans du texte ou un lien automatique ne compte pas.
 */
export function containsActiveContent(markdown: string): boolean {
  if (RAW_TAG.test(markdown.replace(INERT_AUTOLINK, ""))) return true;
  return LIVE_SCHEME.test(
    decodeSchemeEntities(markdown).replace(CONTROL_AND_BACKSLASH, ""),
  );
}
