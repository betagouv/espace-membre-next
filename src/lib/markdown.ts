import MarkdownIt from "markdown-it";

// Toute sortie de ce parseur part dans dangerouslySetInnerHTML : le HTML brut
// doit rester échappé, sinon un texte saisi par un membre exécute du script
// chez ceux qui le lisent.
export function createSafeMarkdown({
  linkClass,
  linkify = false,
  externalLinks = false,
}: {
  linkClass?: string;
  linkify?: boolean;
  externalLinks?: boolean;
} = {}): MarkdownIt {
  const parser = new MarkdownIt({ html: false, linkify });

  if (linkClass || externalLinks) {
    parser.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
      if (linkClass) tokens[idx].attrPush(["class", linkClass]);
      if (externalLinks) {
        tokens[idx].attrPush(["target", "_blank"]);
        tokens[idx].attrPush(["rel", "noopener noreferrer"]);
      }
      return self.renderToken(tokens, idx, options);
    };
  }

  return parser;
}
