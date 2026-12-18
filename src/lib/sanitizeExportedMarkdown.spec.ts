import { expect } from "chai";

import { sanitizeExportedMarkdown } from "./sanitizeExportedMarkdown";

describe("sanitizeExportedMarkdown", () => {
  it("laisse intact le markdown ordinaire", () => {
    const bio =
      "**Dev** chez [beta](https://beta.gouv.fr), [écrire](mailto:a@b.fr), [page](/startups/x)\n\n> citation";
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

  it("neutralise les liens hors http(s) et mailto", () => {
    for (const target of [
      "javascript:void(0)",
      "JavaScript:void(0)",
      "data:text/plain,x",
      "vbscript:x",
      "java&#115;cript:void(0)",
      "javascript&colon;void(0)",
    ]) {
      const out = sanitizeExportedMarkdown(`[x](${target}) ![i](${target})`);
      expect(out, target).to.match(/^\[x\]\(#/);
      expect(out, target).to.contain("![i](#");
      expect(out.toLowerCase(), target).not.to.contain("script:");
    }
  });

  it("neutralise les définitions de liens par référence", () => {
    const out = sanitizeExportedMarkdown(
      "[x][r]\n\n[r]: javascript:void(0)\n[s]: https://beta.gouv.fr",
    );
    expect(out).to.contain("[r]: #");
    expect(out).to.contain("[s]: https://beta.gouv.fr");
  });
});
