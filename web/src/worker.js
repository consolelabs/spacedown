// worker.js: the page engine of the Mac app, away from the page. It gets text and gives HTML; it
// sees no document, and its policy lets it load our own scripts and nothing else.
self.window = self.global = self;
if (!self.SD && typeof importScripts === "function") importScripts("engine.js");

// The engine of the diagrams comes only for a document that has one. diagrams.js wants its text and
// reads it with eval, which the policy forbids. Here it is loaded as a script, and eval gives it back.
var pele;
self.SD_ENGINE = function () {
  if (!self.pele && typeof importScripts === "function") importScripts("pele.js");
  pele = self.pele;
  return pele ? "pele" : null;
};
self.eval = function () { return pele; };

var LIMIT = 30e6; // letters of HTML; a plain file of 3 MB makes about 5

self.onmessage = function (message) {
  var job = message.data, page;
  // Pictures are found by their name, whatever folder the document writes. A document with an
  // address has its pictures on its own host, or where the page it came from had them (known),
  // or where a pattern allows (web).
  function there(address) {
    try { address = new URL(address, job.base); } catch (e) { return false; }
    return address.host === new URL(job.base).host || job.known.indexOf(address.href) >= 0 || !!job.web && new RegExp(job.web).test(address.href);
  }
  function pictures(addresses) {
    var out = {};
    [].concat(addresses).forEach(function (a) {
      var here = /^data:/i.test(a) || job.pictures.indexOf(fileName(a)) >= 0;
      out[a] = { state: here || job.base && there(a) ? "ok" : /^(https?:)?\/\//i.test(a) ? "web" : "missing" };
    });
    return out;
  }
  try {
    var settings = job.settings || {};
    if (settings.theme === "eink-paper" && self.SD && SD.ENUMS && SD.ENUMS.theme.indexOf("eink-paper") < 0) {
      settings = Object.assign({}, settings, { theme: "eink" });
    }
    page = SD.render(job.text, settings, { name: "", now: Date.now(), offline: true, pictures: pictures });
  } catch (e) {
    // Nested too deep for the engine. The plain text is still readable.
    page = { body: '<pre class="sd-w-plain">' + SD.escape(job.text) + "</pre>", css: "" };
  }
  // The 20 seconds hold for the engine only: nothing stops a browser that lays out a huge page.
  if (page.body.length > LIMIT) self.postMessage({ id: job.id, large: true });
  else self.postMessage({ id: job.id, body: page.body, css: page.css });
};

// "a/B%20c.png?x" is "b c.png". document.js has the same function: the two share no scope.
function fileName(address) {
  var name = address.split(/[?#]/)[0];
  try { name = decodeURIComponent(name); } catch (e) { /* a stray % stays as it is */ }
  return name.slice(name.lastIndexOf("/") + 1).normalize("NFC").toLowerCase();
}
