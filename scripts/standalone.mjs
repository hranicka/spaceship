/* build one self-contained HTML out of the built dist/: the bundle and the
   stylesheet are inlined, so the file runs straight from disk — no server, no
   assets, any browser. Usage: node scripts/standalone.mjs <in.html> <out.html> */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const [from, to] = process.argv.slice(2);
if (!from || !to){
  console.error("usage: node scripts/standalone.mjs <built index.html> <out.html>");
  process.exit(1);
}
const src = resolve(from);
let html = readFileSync(src, "utf8");
const dir = dirname(src);
/* a literal </script inside the bundle would close the inline element */
const inline = text => text.replace(/<\/script/gi, "<\\/script");

const script = html.match(/<script[^>]*\bsrc="([^"]+)"[^>]*>\s*<\/script>/);
if (!script){
  console.error("no external script found in " + from);
  process.exit(1);
}
html = html.replace(script[0],
  `<script type="module">\n${inline(readFileSync(join(dir, script[1]), "utf8"))}\n</script>`);

/* any stylesheet link becomes an inline <style>, with woff2 fonts embedded as base64 data URIs */
html = html.replace(/<link[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g,
  (m, href) => {
    const cssPath = join(dir, href);
    const cssDir = dirname(cssPath);
    const css = readFileSync(cssPath, "utf8")
      .replace(/,\s*url\((['"]?)[^)'"]+\.woff(?:\?[^)'"]*)?\1\)\s*format\((['"]?)woff\2\)/gi, "")
      .replace(
        /url\((['"]?)([^)'"]+\.woff2(?:\?[^)'"]*)?)\1\)/gi,
        (u, q, url) => {
          if (/^data:/i.test(url)) return u;
          const cleanUrl = url.split("?")[0];
          const b64 = readFileSync(join(cssDir, cleanUrl)).toString("base64");
          return `url(data:font/woff2;base64,${b64})`;
        }
      );
    return `<style>\n${css}\n</style>`;
  });

const left = html.match(/(?:src|href)="\.?\/?assets\/[^"]+"|url\(\.?\/[^)]+\)/g);
if (left){
  console.error("un-inlined asset references left: " + left.join(", "));
  process.exit(1);
}
const out = resolve(to);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`standalone: ${out} (${(readFileSync(out).length / 1024).toFixed(0)} kB)`);
