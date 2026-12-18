import { expect } from "chai";

import { createSafeMarkdown } from "./markdown";

describe("createSafeMarkdown", () => {
  it("garde le markdown", () => {
    const html = createSafeMarkdown().render(
      "**Mission** [beta](https://beta.gouv.fr)",
    );
    expect(html).to.contain("<strong>Mission</strong>");
    expect(html).to.contain('<a href="https://beta.gouv.fr">beta</a>');
  });

  it("échappe le HTML brut, en bloc comme en ligne", () => {
    const parser = createSafeMarkdown();
    for (const html of [
      parser.render("<div>texte</div>"),
      parser.renderInline("avant <span>texte</span>"),
    ]) {
      expect(html).not.to.match(/<(div|span)\b/);
      expect(html).to.contain("&lt;");
    }
  });

  it("refuse les liens javascript:", () => {
    const html = createSafeMarkdown().render("[x](javascript:void(0))");
    expect(html).not.to.contain("href");
  });

  it("ajoute la classe et isole l'onglet des liens externes", () => {
    const html = createSafeMarkdown({
      linkClass: "fr-link",
      externalLinks: true,
    }).renderInline("[beta](https://beta.gouv.fr)");
    expect(html).to.contain('class="fr-link"');
    expect(html).to.contain('target="_blank"');
    expect(html).to.contain('rel="noopener noreferrer"');
  });
});
