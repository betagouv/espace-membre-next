import DOMPurify from "isomorphic-dompurify";
import MarkdownIt from "markdown-it";

type LinkOptions = {
  linkClass?: string;
  externalLinks?: boolean;
};

type SafeMarkdownOptions = LinkOptions & {
  linkify?: boolean;
  typographer?: boolean;
  breaks?: boolean;
  images?: boolean;
};

// linkify-it 6 ne reconnaît plus "beta.gouv.fr" sans schéma par défaut.
function newParser(options: MarkdownIt.MarkdownItOptions) {
  const parser = new MarkdownIt(options);
  if (options.linkify) parser.linkify.set({ fuzzyLink: true });
  return parser;
}

function decorateLinks(
  parser: MarkdownIt.MarkdownIt,
  { linkClass, externalLinks }: LinkOptions,
) {
  if (!linkClass && !externalLinks) return;
  parser.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    if (linkClass) tokens[idx].attrPush(["class", linkClass]);
    if (externalLinks) {
      tokens[idx].attrPush(["target", "_blank"]);
      tokens[idx].attrPush(["rel", "noopener noreferrer"]);
    }
    return self.renderToken(tokens, idx, options);
  };
}

// Toute sortie de ce parseur part dans dangerouslySetInnerHTML. Le HTML brut y
// reste échappé, sinon un texte saisi par un membre exécute du script chez ceux
// qui le lisent.
export function createSafeMarkdown({
  linkify = false,
  typographer = false,
  breaks = false,
  images = true,
  ...links
}: SafeMarkdownOptions = {}): MarkdownIt.MarkdownIt {
  const parser = newParser({ html: false, linkify, typographer, breaks });
  if (!images) parser.disable("image");
  decorateLinks(parser, links);
  return parser;
}

const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    "a",
    "b",
    "blockquote",
    "br",
    "code",
    "em",
    "i",
    "li",
    "ol",
    "p",
    "pre",
    "s",
    "strong",
    "u",
    "ul",
  ],
  ALLOWED_ATTR: ["href", "title", "class", "target", "rel"],
};

function sanitize(html: string): string {
  return DOMPurify.sanitize(html, SANITIZE_CONFIG);
}

/**
 * Pour une source qui contient du HTML légitime, comme les descriptions d'un
 * agenda externe. Le HTML est accepté puis filtré par une liste blanche de
 * balises. isomorphic-dompurify est indispensable : sans DOM, au rendu serveur,
 * DOMPurify seul renvoie son entrée sans la filtrer.
 */
export function createSanitizedMarkdown({
  linkify = false,
  typographer = false,
  breaks = false,
  ...links
}: Omit<SafeMarkdownOptions, "images"> = {}) {
  const parser = newParser({ html: true, linkify, typographer, breaks });
  parser.disable("image");
  decorateLinks(parser, links);
  return {
    render: (markdown: string) => sanitize(parser.render(markdown)),
    renderInline: (markdown: string) => sanitize(parser.renderInline(markdown)),
  };
}
