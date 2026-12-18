import MarkdownIt from "markdown-it";

// La bio est saisie librement par le membre puis injectée via dangerouslySetInnerHTML.
// Le HTML brut reste donc désactivé. Les images aussi, pour qu'une bio ne puisse pas
// charger une ressource externe chez chaque visiteur de la fiche.
const bioParser = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: true,
}).disable("image");

const SINGLE_PARAGRAPH = /^<p>((?:(?!<p>)[\s\S])*)<\/p>\n?$/;

export function renderBio(bio: string): string {
  const html = bioParser.render(bio.trim());
  const single = html.match(SINGLE_PARAGRAPH);
  return single ? single[1] : html;
}
