// Pages build step: give every published commit a different service worker.
// No API keys, dependencies or database access are needed.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const sha = (process.env.CF_PAGES_COMMIT_SHA ||
  execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' })).trim();
if (!/^[a-f0-9]{40}$/i.test(sha)) throw new Error('Expected a full Git commit SHA.');

const release = 'release-' + sha.toLowerCase();
const worker = path.join(root, 'service-worker.js');
const html = path.join(root, 'index.html');
const sw = fs.readFileSync(worker, 'utf8');
const page = fs.readFileSync(html, 'utf8');
const cachePattern = /const CACHE_NAME = 'mathside-pwa-[^']+';/;
const workerScript = /\.\/js\/pwa\.js\?v=[^"]+/;
const pageScript = /js\/pwa\.js\?v=[^"]+/;
if (!cachePattern.test(sw) || !workerScript.test(sw) || !pageScript.test(page)) {
  throw new Error('Cannot locate Mathside release markers; review the build script.');
}
fs.writeFileSync(worker, sw
  .replace(cachePattern, "const CACHE_NAME = 'mathside-pwa-" + release + "';")
  .replace(workerScript, './js/pwa.js?v=' + release));
fs.writeFileSync(html, page.replace(pageScript, 'js/pwa.js?v=' + release));
console.log('Prepared Mathside release ' + sha.slice(0, 12));
