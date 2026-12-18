import MarkdownIt from "markdown-it";

// La bio est saisie par le membre lui-même et rendue via dangerouslySetInnerHTML :
// le HTML brut doit rester désactivé, sinon n'importe quel membre injecte du script.
const bioParser = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: true,
});

export function renderBio(bio: string): string {
  return bioParser
    .render(bio.trim())
    .replace(/^<p>/, "")
    .replace(/<\/p>\n?$/, "");
}
