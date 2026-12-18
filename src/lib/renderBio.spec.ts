import { expect } from "chai";

import { renderBio } from "./renderBio";

describe("renderBio", () => {
  it("garde le markdown", () => {
    const html = renderBio("**Dev** chez [beta](https://beta.gouv.fr)");
    expect(html).to.contain("<strong>Dev</strong>");
    expect(html).to.contain('<a href="https://beta.gouv.fr">beta</a>');
  });

  const payloads = [
    "<script>alert(1)</script>",
    '<img src=x onerror="alert(1)">',
    "<svg onload=alert(1)>",
    '<iframe src="javascript:alert(1)"></iframe>',
    "<a href=\"#\" onclick=\"alert(1)\">x</a>",
    "<details open ontoggle=alert(1)>",
  ];

  payloads.forEach((payload) => {
    it(`échappe le HTML brut : ${payload}`, () => {
      const html = renderBio(payload);
      expect(html).not.to.match(/<(script|img|svg|iframe|details|a)\b/i);
      expect(html).to.contain("&lt;");
    });
  });

  it("ne rend pas les images", () => {
    const html = renderBio("![x](https://exemple.org/pixel.png)");
    expect(html).not.to.contain("<img");
  });

  it("retire le paragraphe englobant d'une bio sur un seul paragraphe", () => {
    expect(renderBio("Dev\nback")).to.equal("Dev<br>\nback");
  });

  it("garde des paragraphes équilibrés sur une bio de plusieurs paragraphes", () => {
    expect(renderBio("a\n\nb")).to.equal("<p>a</p>\n<p>b</p>\n");
  });

  it("refuse les liens javascript: et data:", () => {
    expect(renderBio("[x](javascript:alert(1))")).not.to.contain("href");
    expect(renderBio("[x](data:text/html;base64,PHNjcmlwdD4=)")).not.to.contain(
      "href",
    );
  });
});
