// The words of https://spacedown.console.so. They describe version 1.8, which people can download.
// Every feature here is in CHANGELOG.md. Read this file again when a new version is out.
const ORIGIN = 'https://spacedown.console.so';
const SOURCE = 'https://github.com/consolelabs/spacedown';
const DOWNLOAD = `${SOURCE}/releases/latest`;
const MAIL = 'support@console.so'; // private-data: allow our public support address
// The page of web/, which opens a file in the browser.
const READ = '/read/';
// A phone cannot install a Mac app, so there the main button opens that page, and a line below writes a mail with the link.
const EMAIL_LINK = `mailto:?subject=${encodeURIComponent('Spacedown for Mac')}&amp;body=${encodeURIComponent(`${ORIGIN}/`)}`;
const NAV = [['Support', '/support/'], ['Contribute', '/contribute/']];
const SHOTS = {
  finder: { file: 'finder.webp', width: 1414, height: 1200, alt: 'A Finder window with nine Markdown files. Three days on the island.md is selected' },
  preview: { file: 'preview.webp', width: 1414, height: 1200, alt: 'The same Finder window with the preview of Spacedown over it: a title, a sentence, a picture of a bay and three small dots in the corner' },
  magazine: { file: 'panel-magazine.webp', width: 1264, height: 1220, alt: 'The same file in the Magazine look: a larger title, and the section heading in the left margin' }
};
const both = (mac, phone) => `<span class="wide">${mac}</span><span class="slim">${phone}</span>`;

// Two pictures of one screen, before and after the space key. The key is a checkbox, so the real space key works too when it has the focus.
const picture = ({ file, width, height, alt }, cls) => `<img class="${cls}" src="/img/${file}" alt="${alt}" width="${width}" height="${height}">`;
const DEMO = `<div class="sd"><input type="checkbox" id="space" aria-label="Preview the file">
<div class="desk">${picture(SHOTS.finder, 'before')}${picture(SHOTS.preview, 'after')}
<label for="space" class="spc">space</label></div>
<p class="cap small muted"><span class="a">${both('Try it: click the space key.', 'Tap the space key.')}</span><span class="b">${both('That’s Spacedown. Click again to go back to Finder.', 'That’s Spacedown. Tap again to go back.')}</span></p></div>`;

const home = (c) => `<section class="hero">${c.icon}<h1>Spacedown</h1>
<p class="lede">Press Space on a Markdown file and read it the way it was meant to look.</p>
<div class="cta"><a class="button wide" href="${DOWNLOAD}">Download for Mac</a><a class="button slim" href="${READ}">Read a Markdown file</a></div>
<p class="muted small slim">It opens in your browser, works offline after the first visit and stays on your device.</p>
<p class="muted small slim">The app is for your Mac: <!--email_off--><a href="${EMAIL_LINK}">Email me the link</a><!--/email_off--><br>Free and open source. Needs macOS 13 or later.</p>
<p class="muted small wide">Free and open source. Needs macOS 13 or later.</p>
<p class="small wide"><a href="${READ}">Read a Markdown file in your browser</a></p>
${DEMO}</section><p class="intro">Finder already shows a preview when you press Space. For Markdown, that is plain text, or only the simple parts on the newest macOS. Spacedown shows the headings, tables, lists, math and diagrams. There is no new app to learn, and it works without the internet.</p>
<h2>Set it up in three steps</h2>
<ol class="steps"><li><a href="${DOWNLOAD}">Download Spacedown</a>, the file that ends in .dmg, and drag it to your Applications folder.</li>
<li>Open it once. That turns the preview on, and the window tells you when Spacedown opens your documents.</li>
<li>Select a Markdown file in Finder and press Space.</li></ol>
<p class="small">With Homebrew: <code>brew install --cask consolelabs/tap/spacedown</code></p>
<h2>What it shows</h2>
<ul class="feat"><li><b>Four looks.</b> Quattro gives words and lines room, and a heading stands close to its own text. Magazine has the font of your Mac, a large title and the section headings in the left margin, so a long document is quick to scan. E-ink Paper (warm paper) and E-ink (matte grey) keep the spacing of Quattro in dark ink with thin lines, no colour and no motion. Pick any of the four in a two-by-two grid in Settings.</li>
<li><b>Your text first.</b> A document opens with its text and three small dots in the corner. Point at them, and the tools appear: X-ray, Present, the reading time and, from three headings on, an outline. The dots are blue when there are new passages.</li>
<li><b>Tables and code.</b> Code gets its colours, and a wide table takes the whole window before it has to scroll. In a column of amounts, quiet grey bars behind the numbers let you see the largest at a glance.</li>
<li><b>Abbreviations.</b> When a document says what one means, point at it further down and a small box shows the meaning again.</li>
<li><b>Math and diagrams.</b> LaTeX formulas and Mermaid diagrams are drawn on your Mac, and a click on a diagram shows it large.</li>
<li><b>Notes and links between files.</b> Obsidian callouts and [[wikilinks]] look right, and front matter turns into a small table.</li>
<li><b>Files that end in .mdx.</b> Nothing in them is run, and a component shows as a box with its name.</li>
<li><b>Reading modes and slides.</b> Present mode makes slides from your headings. The page in your browser has a Read menu with modes like Skim and Bionic.</li>
<li><b>Read in your browser, even offline.</b> <a href="${READ}">spacedown.console.so/read/</a> works without internet after the first visit and has all four looks. On a phone, a thin strip at the bottom shows your place, time left and current section, and opens controls for the looks, text size (A- and A+), Light, Dark or System, TOC and Open.</li>
<li><b>Copy with place.</b> Copy words together with the name of the file and the line, ready to paste into a chat with your agent.</li>
<li><b>For people who write code.</b> The app brings a command-line tool, with an MCP server that lets an agent render, screenshot and check Markdown.</li>
<li><b>Light and dark.</b> It follows your Mac, with soft charcoal in dark mode for the E-ink looks.</li></ul>
<h2>Another look</h2>
<p>The preview at the top is in Quattro. This is the same file in Magazine. E-ink Paper and E-ink share Quattro’s calm spacing in dark ink, with no colour and no motion.</p>
${c.shot(SHOTS.magazine)}
<h2>Free and open source</h2>
<p>The preview is free, with no trial and no time limit. The source is on <a href="${SOURCE}">GitHub</a>.</p>
${c.family}`;

const support = (c) => `<h1>Support</h1>
<p class="lede">Most problems have a quick fix below. If yours doesn’t, <a href="${SOURCE}/issues">report it on GitHub</a> or email ${c.mail(MAIL)}.</p>
<p>Say which macOS you use, your Spacedown version and what happened. If one file looks wrong, send a short example of it.</p>
<section class="card"><h2>Find your problem</h2><ul class="toc"><li><a href="#plain">I still see plain text</a></li><li><a href="#pictures">A picture from the web is missing</a></li><li><a href="#copy">Copy with place is not in the menu</a></li><li><a href="#update">Get a newer version</a></li><li><a href="#remove">Remove Spacedown</a></li></ul></section>
<h2 id="plain">I still see plain text</h2>
<ol class="steps"><li>Make sure Spacedown is in your Applications folder, and open it. General says who opens your documents.</li><li>If it is another preview, click Open System Settings and turn on Spacedown. The list is in General › Login Items &amp; Extensions › Quick Look.</li><li>Back in Spacedown, click Preview a sample. If that shows plain text too, click “No preview? See what to try” and follow the three steps.</li><li>Select your file in Finder and press Space again.</li></ol>
<h2 id="pictures">A picture from the web is missing</h2>
<p>That is on purpose. The preview loads nothing from the web, so it leaves a box with the address of the picture. Save the picture beside the document to see it.</p>
<p>The App Store version may read only the document itself, so there a picture beside it is a box too.</p>
<h2 id="copy">Copy with place is not in the menu</h2>
<p>Open Spacedown. In General, beside Copy with place, click Keyboard Settings. Choose Services, open Text and turn on Copy with place. After that, select words in the preview, right-click and choose Services › Copy with place.</p>
<h2 id="update">Get a newer version</h2>
<p>If you have Spacedown from the App Store, new versions come from there.</p>
<p>If you downloaded it from this website, get the new one from the <a href="${DOWNLOAD}">releases page</a> and replace the old one in your Applications folder. Then open it once, or the space key won’t show your files in Spacedown. With Homebrew, run <code>brew upgrade --cask spacedown</code>.</p>
<h2 id="remove">Remove Spacedown</h2>
<p>Move it from your Applications folder to the Trash. Finder goes back to its own preview.</p>`;

const contribute = () => `<h1>Contribute</h1>
<p class="lede">Spacedown is open source. You can help with a report, an idea or code.</p>
<section class="card"><h2>Report a problem or an idea</h2><p>Look through the open issues first. If yours is there, a thumbs-up counts. If a file looks wrong, add a short example of it.</p><p class="act"><a class="button" href="${SOURCE}/issues">Open an issue on GitHub</a></p></section>
<h2>Write code</h2>
<p>Open an issue before anything bigger than a small fix, so we agree on it first. The <a href="${SOURCE}/blob/main/CONTRIBUTING.md">contributing guide</a> takes you from a fresh copy to a passing test. Report a security problem in private, the way the <a href="${SOURCE}/blob/main/SECURITY.md">security page</a> says.</p>`;

const privacy = (c) => `<h1>Privacy</h1>
<p class="lede">Spacedown doesn’t collect anything about you.</p>
<h2>Your files stay on your Mac</h2><p>The preview is made on your Mac and never goes online. Nothing you look at leaves it.</p>
<h2>Reading in your browser</h2><p><a href="${READ}">spacedown.console.so/read/</a> opens a Markdown file inside your browser. The file and its pictures stay on your device, are sent to nobody and are gone when you close the page. The page itself comes from our server, like any web page. It keeps a copy of its own files on your device, so that it also opens without internet. It remembers the look, the text size and light or dark, and only once you change them.</p>
<h2>The browser extension</h2><p>It starts only when you press it, and reads only the tab you are in. The page is made in your browser, and the text is sent to nobody. Pictures from the web come from their own servers, as on any web page, and such a request may carry the cookies your browser holds for that server. It keeps one thing in your browser, the look you chose, and only once you change it. Its use of data follows the Chrome Web Store User Data Policy, including the Limited Use requirements.</p>
<h2>Third parties</h2><p>There are no accounts, no analytics, no crash reports and no ads.</p>
<h2>The mail list</h2><p>This website has a field for our mail list, at the end of the first page. If you type your mail address there and confirm it, we keep the address, the site and the day until you leave the list. If you do not confirm it, we delete it after 48 hours. Cloudflare sends the mails for us and keeps some records longer. The app has nothing to do with it. <a href="https://letters.console.so/privacy">What we keep</a></p>
<h2>Questions</h2><p>Email ${c.mail(MAIL)}.</p>`;

const notFound = () => `<h1>Page not found</h1>
<p class="lede">This page doesn’t exist. <a href="/">Go to the home page</a>.</p>`;

const PAGES = [
  { path: '', title: 'Spacedown · Read Markdown in Quick Look', description: 'Press Space on a Markdown file and read it the way it was meant to look.', body: home },
  { path: 'support/', nav: 'Support', title: 'Support · Spacedown', description: 'Most problems have a quick fix below.', body: support },
  { path: 'contribute/', nav: 'Contribute', title: 'Contribute · Spacedown', description: 'Spacedown is open source. You can help with a report, an idea or code.', body: contribute },
  { path: 'privacy/', title: 'Privacy · Spacedown', description: 'Spacedown doesn’t collect anything about you.', body: privacy },
  { path: '404.html', noindex: true, title: 'Page not found · Spacedown', description: 'This page doesn’t exist.', body: notFound }
];

// The row at the end of the home page.
const APPS = [
  { id: 'hidden-bar', name: 'Hidden Bar', line: 'Hide menu bar icons', site: 'https://hidden.console.so' },
  { id: 'blurred', name: 'Blurred', line: 'Dim every window but one', site: 'https://blurred.console.so' },
  { id: 'hacker-bar', name: 'Hacker Bar', line: 'Hacker News in the menu bar', site: 'https://hackerbar.console.so' },
  { id: 'mini-host', name: 'Mini Host', line: 'See what your Mac at home runs', site: 'https://minihost.console.so' }
];

// The pictures other sites show for a link: 2400 x 1260, one for the pages and one for /read/.
const SHARE = { file: 'og.jpg', alt: 'A Markdown file in Finder and its Spacedown preview, a calm page with a picture. Peek inside without opening.' };
const READ_SHARE = { file: 'read.jpg', alt: 'A Markdown file open as a calm page, with a picture of a bay at sunrise. Drop a Markdown file, and read.' };
const FOOTER = [['Home', '/'], ...NAV, ['Privacy', '/privacy/'], ['Source on GitHub', SOURCE]];

module.exports = { ORIGIN, NAV, FOOTER, PAGES, APPS, SHARE, READ_SHARE };
