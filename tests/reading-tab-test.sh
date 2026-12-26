#!/usr/bin/env bash
# reading-tab-test.sh: the Reading tab of Settings: its rows, what they store, Restore
# defaults, and the small sample page the render core draws. Compiles the app's own two
# files with a small main; opens no window. It uses the settings group of the test build
# (.dev) and puts back what it found there. Needs swiftc.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
if ! command -v swiftc >/dev/null 2>&1; then echo "skip: swiftc not found (install Xcode)"; exit 0; fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/reading-tab-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cat > "${WORK}/main.swift" <<'SWIFT'
import Foundation

var passed = 0, failures = 0
func check(_ ok: Bool, _ what: String) {
    if ok { passed += 1; print("  ok: \(what)") } else { failures += 1; print("FAIL: \(what)") }
}
let store = SpacedownSettings.store
let found = SpacedownSettings.stored()
for k in SpacedownSettings.defaults.keys { store.removeObject(forKey: k) }

let options = ReadingOption.groups.flatMap { $0.options }
let names = options.map { $0.id }
check(SettingsTab.shown == [.general, .reading, .xray], "Reading stands between General and X-ray")
check(ReadingOption.groups.map { $0.label } == ["Page", "Tables and code", "Opening"], "three groups: Page, Tables and code, Opening")
check(names == SpacedownSettings.readingKeys, "seven rows, one for each contract key, in its order")

let model = SettingsModel()
check(names.allSatisfy { model.reading[$0] == true }, "all seven are on at first")
check(SpacedownSettings.stored().isEmpty, "looking at them stores nothing")
for name in names {
    model.setReading(name, false)
    check(SpacedownSettings.stored()[name] as? Bool == false && model.reading[name] == false, "\(name) off is stored as false")
}
check(SettingsModel().reading.values.allSatisfy { !$0 }, "a new window reads all seven back")
model.theme = "paper"
model.xrayEnabled = true
model.restoreDefaults(keys: SpacedownSettings.readingKeys)
check(Set(SpacedownSettings.stored().keys) == ["theme", "xrayEnabled"], "Restore defaults removes the seven keys and nothing else")
check(names.allSatisfy { model.reading[$0] == true }, "and all seven are on again")
model.setReading("topLine", false)
model.restoreDefaults(keys: SettingsModel.generalKeys + SettingsModel.xrayKeys)
check(SpacedownSettings.stored()["topLine"] as? Bool == false, "Restore defaults on the other tabs leaves Reading alone")

let sample = ReadingSample(resources: URL(fileURLWithPath: CommandLine.arguments[1]))
let off = Dictionary(uniqueKeysWithValues: names.map { ($0, false) })
let page = sample.html(settings: [:]) ?? "", plain = sample.html(settings: off) ?? ""
check(page.contains("Arrel coast") && page.contains("<table") && page.contains("exiftool"), "the render core draws the sample")
check(!plain.isEmpty && !plain.contains("sd-h-"), "all seven off: a page as in 1.2")
check(page.contains("default-src 'none'"), "the content policy of the sample allows no script and no address")
check((sample.html(settings: ["theme": "paper"]) ?? "").contains("data-sd-theme=\"paper\""), "the sample has the look of the person's theme")
check(ReadingSample(resources: URL(fileURLWithPath: "/nowhere")).html(settings: [:]) == nil, "no core: no page, no crash")

// A plug-in that prints what it gets: the sample hands every row and the facts to the core.
let probe = ReadingSample(resources: URL(fileURLWithPath: CommandLine.arguments[2]))
let told = probe.html(settings: [:]) ?? ""
check(told.contains("changed 10 min ago"), "the sample was changed ten minutes ago")
check(told.contains("opened before without: We sleep"), "and opened before, without one passage")
for name in names {
    check(told.contains("\(name)=true") && (probe.html(settings: [name: false]) ?? "").contains("\(name)=false"), "\(name) reaches the sample")
}

for k in SpacedownSettings.defaults.keys {
    if let v = found[k] { store.set(v, forKey: k) } else { store.removeObject(forKey: k) }
}
print(failures == 0 ? "reading-tab-test: all \(passed) passed" : "reading-tab-test: \(passed) passed, \(failures) FAILED")
exit(failures == 0 ? 0 : 1)
SWIFT
CORE="${ROOT}/integrations/safari/quick-look/Resources"
mkdir "${WORK}/probe"
cp "$CORE"/* "${WORK}/probe/"
printf '\nprobe.js\n' >> "${WORK}/probe/load-order.txt"
cat > "${WORK}/probe/probe.js" <<'JS'
SD.register({
  id: "probe", order: 1,
  transform: function (html, cfg, page) { page.probe = /We sleep/.test(html); return html; },
  memory: function (cfg, page) { return { slept: page.probe }; },
  top: function (cfg, page) {
    var f = page.facts;
    return "<p>changed " + Math.round((f.now - f.modified) / 60000) + " min ago, " +
      (f.memory && !f.memory.slept && page.probe ? "opened before without: We sleep" : "") +
      SD.READING_KEYS.map(function (k) { return k + "=" + cfg[k]; }).join(" ") + "</p>";
  }
});
JS
swiftc -Onone -D DEBUG -o "${WORK}/check" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/Onboarding.swift" \
    "${ROOT}/integrations/safari/shared/SpacedownSettings.swift" >"${WORK}/build.log" 2>&1 || {
    grep -E 'error' "${WORK}/build.log" || cat "${WORK}/build.log"
    echo "FAIL: the test does not compile"
    exit 1
}
"${WORK}/check" "$CORE" "${WORK}/probe"
