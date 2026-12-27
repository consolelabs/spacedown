// scope.js: a stylesheet made for a whole page, made to fit our page in its shadow tree. There
// ":root" is the element with the class sd-root, "rem" is its letter size (page.js registers
// --sd-rem as a length), and fonts and paper are set from outside.
function SpacedownScope(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@(font-face|page)\s*\{[^}]*\}/g, "")
    .replace(/:root\b/g, ".sd-root")
    .replace(/(^|[^\w.#-])(-?(?:\d+\.?\d*|\.\d+))rem\b/g, "$1calc($2 * var(--sd-rem))");
}
if (typeof module === "object") module.exports = SpacedownScope;
