// wall.js: the second wall. The page has been through SD.sanitize already. On a web page of ours
// the policy of the page would stop what slips through; here the tab has the policy of the site,
// so this file takes its part. It reads the parsed page, never its text, and nothing is parsed
// again after it: what is not on these lists does not reach the tab.
self.SpacedownWall = function (body, mayLoad) {
  "use strict";
  var HTML = "a abbr article aside b bdi bdo blockquote br caption center cite code col colgroup dd del details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img input ins kbd label li main mark nav ol p picture pre q rp rt ruby s samp section small source span strike strong sub summary sup table tbody td tfoot th thead tr tt u ul var wbr";
  var MATH = "math semantics annotation mrow mi mn mo ms mtext mspace msup msub msubsup mfrac msqrt mroot mover munder munderover mtable mtr mtd mlabeledtr mstyle mpadded mphantom menclose merror mmultiscripts mprescripts none";
  var SVG = "svg g path line rect";
  var TAGS = new Set((HTML + " " + MATH + " " + SVG).split(" "));
  var ATTRIBUTES = new Set(("class id title lang dir role style href src srcset media type alt width height align valign name rel tabindex colspan rowspan span scope start reversed value open checked disabled for " +
    "xmlns viewbox preserveaspectratio d x x1 x2 y y1 y2 fill stroke stroke-width " +
    "display encoding mathvariant mathsize mathcolor mathbackground stretchy fence separator accent accentunder lspace rspace minsize maxsize symmetric largeop movablelimits form linethickness columnalign rowalign columnspacing rowspacing columnlines rowlines frame framespacing notation scriptlevel displaystyle voffset depth").split(" "));
  var IMAGE = /^data:image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i;

  function address(value) { return /^#/.test(value) || /^(https?|mailto|tel|file):/i.test(value.replace(/[\x00-\x20]/g, "")); }
  function picture(value) { return IMAGE.test(value) || mayLoad(value); }
  function keep(e, name, value) {
    if (/^(aria-[a-z]+|data-(?!do$|to$|view$)[a-z0-9-]+)$/.test(name)) return true;
    if (!ATTRIBUTES.has(name)) return false;
    if (name === "href") return e.localName === "a" && address(value);
    if (name === "src") return e.localName === "img" && picture(value);
    if (name === "srcset") return e.localName === "source" && IMAGE.test(value) && !/\s/.test(value); // a diagram of ours
    // A style that asks for a file, or leaves its place. "\" could hide a word.
    if (name === "style") return !/url|image|src|\\|@|fixed|sticky/i.test(value);
    return !/url\s*\(|javascript:/i.test(value) || name === "title" || name === "alt";
  }

  [].slice.call(body.querySelectorAll("*")).forEach(function (e) {
    // <p is="x-y"> is an element of the site. Like a handler, that name outlives its attribute, and
    // the code of the site would then run inside our tree.
    if (!TAGS.has(e.localName) || e.hasAttribute("is") || e.localName === "input" && e.getAttribute("type") !== "checkbox") return e.remove();
    [].slice.call(e.attributes).forEach(function (a) {
      if (!keep(e, a.name.toLowerCase(), a.value)) e.removeAttributeNode(a);
    });
    // Names that start with sd-w- are those of our controls.
    [].slice.call(e.classList).forEach(function (name) { if (/^sd-w-(?!plain$)/.test(name)) e.classList.remove(name); });
  });
  // A handler such as onerror belongs to the world of the site, and in Chrome it outlives its
  // attribute when an extension takes that away. A copy has the attributes and no handler.
  return body.cloneNode(true);
};
