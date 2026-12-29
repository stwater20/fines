// Run against the published static HTML, independently of the generator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const load = path => readFileSync(join(root, path), 'utf8');
const host = 'https://' + load('CNAME').trim();
const urls = Array.from(load('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
function indexPages(dir = '') {
  const result = [];
  for (const item of readdirSync(join(root,dir), { withFileTypes: true })) {
    if (item.name.startsWith('.') || ['node_modules','assets','tools','docs'].includes(item.name)) continue;
    if (item.isDirectory()) result.push(...indexPages(dir + item.name + '/'));
    else if (item.name === 'index.html') result.push(dir + item.name);
  }
  return result;
}
const pages = indexPages();
const structured = html => Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g), m => JSON.parse(m[1]));

test('every index page has a single canonical in the sitemap, unique title and description', () => {
  const titles = new Set(), descriptions = new Set();
  assert.equal(new Set(urls).size, urls.length);
  assert.deepEqual(urls.slice().sort(), pages.map(p => host + '/' + p.slice(0,-10)).sort());
  for (const path of pages) {
    const html = load(path);
    const canonical = host + '/' + path.slice(0,-10);
    const links = Array.from(html.matchAll(/<link rel="canonical" href="([^"]+)"/g), m => m[1]);
    assert.deepEqual(links, [canonical], path);
    assert.ok(html.includes(`<meta property="og:url" content="${canonical}">`), path);
    assert.doesNotMatch(html, /name="robots" content="[^"]*noindex/);
    const title = html.match(/<title>(.+?)<\/title>/)?.[1];
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
    assert.ok(title && !titles.has(title), path);
    assert.ok(description && !descriptions.has(description), path);
    titles.add(title); descriptions.add(description);
    assert.ok(structured(html).length, path);
  }
});

test('both new guides are linked in HTML, with static answers and matching structured data', () => {
  for (const slug of ['hsuehshan-tunnel','safe-following-distance']) {
    const path = 'guides/' + slug + '/';
    for (const ref of ['index.html','guides/index.html','violations/following-distance/index.html']) {
      assert.ok(load(ref).includes(path), ref);
    }
    const html = load(path + 'index.html');
    const doc = structured(html);
    const article = doc.find(o => o['@type'] === 'Article');
    assert.equal(article.url, host + '/' + path);
    assert.ok(article.dateModified >= article.datePublished);
    const visible = html.split('<body')[1];
    for (const question of doc.find(o => o['@type'] === 'FAQPage').mainEntity) {
      assert.ok(visible.includes(question.name));
      assert.ok(visible.includes(question.acceptedAnswer.text));
    }
    assert.match(visible, /<noscript>.*50 公尺.*100 公尺/);
    assert.ok(visible.includes('play/?mode=tunnel'));
    assert.doesNotMatch(visible, /未開頭燈 · NT\$ 1,200/);
  }
});
