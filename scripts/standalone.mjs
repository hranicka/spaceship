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

/* any stylesheet link becomes an inline <style> the same way */
html = html.replace(/<link[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g,
  (m, href) => `<style>\n${readFileSync(join(dir, href), "utf8")}\n</style>`);

const left = html.match(/(?:src|href)="\.?\/?assets\/[^"]+"/g);
if (left){
  console.error("un-inlined asset references left: " + left.join(", "));
  process.exit(1);
}
const out = resolve(to);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`standalone: ${out} (${(readFileSync(out).length / 1024).toFixed(0)} kB)`);
