// hostile.js: twelve files that try to break out of the page. All but the bombs (10) lie in hostile/. Each attack that
// runs writes its number into window.__pwned; each one that phones home asks for /leak-<number>.
const fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "hostile");

const many = "\n```mermaid\nflowchart TD\n" + Array.from({ length: 450 }, (_, i) => `  N${i % 30} --> M${(i * 7) % 31}`).join("\n") + "\n```\n";
const bombs = "# Bombs\n\n" + ["[".repeat(20000), ">".repeat(8000) + " deep", "*a **b ".repeat(8000), "<b ".repeat(20000), "`".repeat(9999),
  "- ".repeat(3000) + "x", "$".repeat(9999), "![](".repeat(5000), "<!--".repeat(9000)].join("\n\n") + "\n\nEnd.\n";

// other: the address that plays "another host"
exports.files = (other = "http://127.0.0.1:8001") => fs.readdirSync(dir).sort().map((name) => {
  const text = fs.readFileSync(path.join(dir, name), "utf8").replaceAll("127.0.0.1:8001", other.replace("http://", ""));
  return { name, text: name.startsWith("08") ? text + many : text };
}).concat({ name: "10-bombs.md", text: bombs });

// Runs in the page with one hostile file: what ran, what is still in the page, and whether our controls
// still work. "free": nothing lies over our strip. The page hides the strip while it shows a sentence
// of its own, so a document that never came is told apart from one that covers us.
exports.LOOK = `await give(file(a[0], a[1]));
  if (view() !== "page") return { ran: window.__pwned || "", left: [], works: false, why: "the document was not shown: " + view() + ", " + document.body.innerText.trim().slice(0, 200) };
  document.querySelectorAll("details").forEach((d) => { d.open = !d.open; }); await wait(700);
  const left = parts().flatMap((p) => [p, ...p.querySelectorAll("*")]).filter((e) => /^(script|iframe|object|embed|meta|base|form|link|video|audio)$/.test(e.localName) || [...e.attributes].some((x) => /^on/.test(x.name) ||
    (/^(href|src|action)$/.test(x.name) && /^\\s*(javascript|vbscript):/i.test(x.value)) || (/^(class|id)$/.test(x.name) && x.value.split(/\\s+/).some((w) => /^(sd-w-(?!(mouse|touch|add|plain)$)|sd-present$)/i.test(w))))).map((e) => e.outerHTML.slice(0, 90));
  const ran = window.__pwned || "", d = $(".sd-w-strip").getBoundingClientRect(), top = document.elementFromPoint(d.x + d.width / 2, d.y + d.height / 2), free = top === $(".sd-w-strip") || $(".sd-w-strip").contains(top);
  $(".sd-w-strip").click(); const opens = seen($(".sd-w-nav"));
  clicks.length = 0; $(".sd-w-end button").click(); own.find((e) => e.classList.contains("sd-w-nav")).querySelector('[data-do="choose"]').click();
  const loose = strangers().some((e) => e.nodeType === 3), ours = clicks.join() === "ours,ours" ? "" : "clicked " + clicks;
  await give(file("next.md", "# Still here"));
  const next = strangers().length === 1 && /^Still here$/.test(parts()[0].innerText.trim()), title = document.title;
  history.back(); await until(() => view() === "empty");
  const back = strangers().length === 0 && /^Drop a Markdown file, and read\\.\\s+Or choose one\\.$/.test(document.body.innerText.trim());
  return { ran, left, works: free && opens && !loose && !ours && next && back && title === "Still here", why: JSON.stringify({ free, opens, loose, ours, next, back, title }) }`;
