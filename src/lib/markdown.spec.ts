import { expect } from "chai";

import { createSafeMarkdown, createSanitizedMarkdown } from "./markdown";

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

describe("createSanitizedMarkdown", () => {
  const parser = createSanitizedMarkdown({
    linkify: true,
    linkClass: "fr-link--sm",
    externalLinks: true,
  });

  it("garde le HTML de mise en forme", () => {
    const html = parser.renderInline(
      'Salle 3<br><b>Visio</b> : <a href="https://exemple.org">lien</a>',
    );
    expect(html).to.contain("<br>");
    expect(html).to.contain("<b>Visio</b>");
    expect(html).to.contain('href="https://exemple.org"');
  });

  it("filtre le HTML actif, y compris au rendu serveur", () => {
    const html = parser.render(
      '<script>alert(1)</script><img src=x onerror="alert(1)"><a href="javascript:alert(1)">x</a>',
    );
    expect(html).not.to.match(/<(script|img)\b/i);
    expect(html).not.to.contain("javascript:");
  });
});
