import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { prepareIndex } from "./static";
import { STYLE_NONCE, SONNER_STYLE_HASH, styleSources } from "./csp";

/**
 * Security: the Content-Security-Policy allows no inline styles
 * (`style-src 'self'` plus one hash) — except the stylesheet sonner, the web
 * app's toast library, writes into a `<style>` element when it loads. This
 * test recomputes that hash from the installed sonner package, so a bump of
 * sonner fails here until `SONNER_STYLE_HASH` in `app.ts` is updated to the
 * hash of the styles sonner then injects.
 */
describe("the hash of sonner's injected styles", () => {
  it("matches the hash in the Content-Security-Policy", () => {
    // The web app's dependency (workspace-hoisted to the repository root).
    const dist = createRequire(import.meta.url).resolve("sonner");
    const bundled = readFileSync(dist, "utf8");
    const injection = bundled.match(/__insertCSS\("((?:[^"\\]|\\.)*)"\)/);
    if (!injection)
      throw new Error("sonner no longer injects its styles; drop SONNER_STYLE_HASH from app.ts");
    const styles = JSON.parse(`"${injection[1]}"`) as string;
    const hash = `'sha256-${createHash("sha256").update(styles, "utf8").digest("base64")}'`;
    expect(hash).toBe(SONNER_STYLE_HASH);
  });

  it("names the style nonce in the page that the Content-Security-Policy allows", () => {
    // The web app copies the nonce into window.__webpack_nonce__, so the two
    // must be the same value: the one this process generated (csp.ts).
    const page = prepareIndex("<html><head></head><body></body></html>");
    expect(page).toContain(`<meta name="csp-style-nonce" content="${STYLE_NONCE}" />`);
    expect(styleSources()).toContain(`'nonce-${STYLE_NONCE}'`);
  });
});
