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
