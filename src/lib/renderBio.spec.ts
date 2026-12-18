import { expect } from "chai";

import { renderBio } from "./renderBio";

describe("renderBio", () => {
  it("échappe le HTML brut", () => {
    const html = renderBio('<img src=x onerror="alert(1)">');
    expect(html).not.to.contain("<img");
  });

  it("ne rend pas les images markdown", () => {
    const html = renderBio("![x](https://exemple.org/pixel.png)");
    expect(html).not.to.contain("<img");
  });

  it("retire le paragraphe englobant d'une bio sur un seul paragraphe", () => {
    expect(renderBio("Dev\nback")).to.equal("Dev<br>\nback");
  });

  it("garde des paragraphes équilibrés sur une bio de plusieurs paragraphes", () => {
    expect(renderBio("a\n\nb")).to.equal("<p>a</p>\n<p>b</p>\n");
  });
});
