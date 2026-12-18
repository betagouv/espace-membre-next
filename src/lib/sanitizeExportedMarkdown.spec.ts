import { expect } from "chai";

import { sanitizeExportedMarkdown } from "./sanitizeExportedMarkdown";

const hasLiveScheme = (output: string) =>
  /(javascript|vbscript|livescript|data|file):/.test(
    output.replace(/[\\\u0000-\u001f\u007f]/g, "").toLowerCase(),
  );

describe("sanitizeExportedMarkdown", () => {
  it("laisse intact le markdown ordinaire", () => {
    const bio =
      "**Dev** chez [beta](https://beta.gouv.fr), [écrire](mailto:a@b.fr), [page](/startups/x)\n\n> citation\n\nR&D, métadonnées : oui, metadata: non\n\n[r]: https://beta.gouv.fr";
    expect(sanitizeExportedMarkdown(bio)).to.equal(bio);
  });

  it("convertit les <br> en sauts de ligne markdown", () => {
    expect(sanitizeExportedMarkdown("un<br>deux<BR/>trois<br />")).to.equal(
      "un  \ndeux  \ntrois  \n",
    );
  });

  it("échappe toute autre balise", () => {
    const out = sanitizeExportedMarkdown(
      'a <span class="x">b</span> <img src="y"> <!-- c -->',
    );
    expect(out).not.to.contain("<");
    expect(out).to.contain("&lt;span");
    expect(out).to.contain("&lt;img");
  });

  it("rend les entités littérales, y compris hors plage Unicode", () => {
    const out = sanitizeExportedMarkdown("a &#106; b &#x110000; c &colon; d");
    expect(out).to.equal("a &amp;#106; b &amp;#x110000; c &amp;colon; d");
  });

  const variants = [
    "[x](javascript:void(0))",
    "![i](JavaScript:void(0))",
    "[x](data:text/plain,x)",
    "[x](vbscript:x)",
    "[x](javascript\\:void(0))",
    "[x](java\tscript:void(0))",
    "[x](java&#115;cript:void(0))",
    "[x](javascript&colon;void(0))",
    "[x][r]\n\n[r]: javascript:void(0)",
    "[x][r]\n\n[r]:\n  javascript:void(0)",
    "[x][a\\]b]\n\n[a\\]b]: javascript:void(0)",
  ];

  variants.forEach((markdown) => {
    it(`casse le schéma exécutable : ${JSON.stringify(markdown)}`, () => {
      const out = sanitizeExportedMarkdown(markdown);
      expect(hasLiveScheme(out)).to.be.false;
      expect(out).not.to.match(/&(?!amp;|lt;)/);
    });
  });

  it("est idempotent", () => {
    const once = sanitizeExportedMarkdown(variants.join("\n") + "<br><b>x</b>");
    expect(sanitizeExportedMarkdown(once)).to.equal(once);
  });
});
