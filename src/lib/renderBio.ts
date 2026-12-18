import { createSafeMarkdown } from "@/lib/markdown";

// Pas d'images, pour qu'une bio ne puisse pas charger une ressource externe chez
// chaque visiteur de la fiche.
const bioParser = createSafeMarkdown({
  linkify: true,
  typographer: true,
  breaks: true,
  images: false,
});

const SINGLE_PARAGRAPH = /^<p>((?:(?!<p>)[\s\S])*)<\/p>\n?$/;

export function renderBio(bio: string): string {
  const html = bioParser.render(bio.trim());
  const single = html.match(SINGLE_PARAGRAPH);
  return single ? single[1] : html;
}
