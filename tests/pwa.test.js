import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const site = new URL('../docs/', import.meta.url);
const scope = 'https://example.com/yankertime/';
const source = await readFile(new URL('sw.js', site), 'utf8');

function createWorker() {
  const listeners = new Map();
  const stores = new Map();
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const entries = stores.get(name);
      return {
        async addAll(urls) {
          for (const url of urls) {
            const path = url.slice(scope.length) || 'index.html';
            entries.set(url, new Response(await readFile(new URL(path, site))));
          }
        },
        async match(request) {
          return entries.get(typeof request === 'string' ? request : request.url)?.clone();
        },
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
  };
  vm.runInNewContext(source, {
    URL, caches,
    self: {
      registration: { scope },
      addEventListener: (name, listener) => listeners.set(name, listener),
    },
    fetch: async () => { throw new Error('Offline'); },
  });
  return {
    stores,
    async install() {
      let completed;
      listeners.get('install')({ waitUntil: promise => { completed = promise; } });
      await completed;
    },
    async activate() {
      let completed;
      listeners.get('activate')({ waitUntil: promise => { completed = promise; } });
      await completed;
    },
    fetch(request) {
      let response;
      listeners.get('fetch')({ request, respondWith: promise => { response = promise; } });
      return response;
    },
  };
}

test('installed app should open offline under a GitHub Pages subpath with a query string', async () => {
  const worker = createWorker();
  await worker.install();

  const response = await worker.fetch({ url: `${scope}?source=homescreen`, method: 'GET', mode: 'navigate' });

  assert.equal(response.status, 200);
  assert.match(await response.text(), /<title>yankertime/);
});

test('installed app should serve all scripts, styles, fonts and icons offline', async () => {
  const worker = createWorker();
  await worker.install();
  const paths = ['app.js', 'clock.js', 'style.css', 'fonts/Ubuntu-R.ttf', 'fonts/Ubuntu-M.ttf',
    'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
    'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];

  const responses = await Promise.all(paths.map(path => worker.fetch({ url: scope + path, method: 'GET' })));

  assert.equal(responses.length, paths.length);
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }
});

test('worker should leave unrelated requests and writes to the browser', () => {
  const worker = createWorker();

  const unrelated = worker.fetch({ url: 'https://example.com/other-app/app.js', method: 'GET' });
  const write = worker.fetch({ url: scope, method: 'POST' });

  assert.equal(unrelated, undefined);
  assert.equal(write, undefined);
});

test('activation should preserve current offline assets and other apps while removing obsolete caches', async () => {
  const worker = createWorker();
  await worker.install();
  const [currentCache] = worker.stores.keys();
  worker.stores.set('yankertime-old', new Map());
  worker.stores.set('another-app-v1', new Map());

  await worker.activate();
  const script = await worker.fetch({ url: scope + 'app.js', method: 'GET' });

  assert.deepEqual([...worker.stores.keys()], [currentCache, 'another-app-v1']);
  assert.equal(await script.text(), await readFile(new URL('app.js', site), 'utf8'));
});

test('manifest should launch a standalone app within its deployed subpath with valid phone icons', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', site), 'utf8'));

  const start = new URL(manifest.start_url, scope).href;
  const resolvedScope = new URL(manifest.scope, scope).href;
  const icons = await Promise.all(manifest.icons.map(async icon => {
    const png = await readFile(new URL(icon.src, site));
    return { size: icon.sizes, purpose: icon.purpose, width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
  }));

  assert.equal(start, scope);
  assert.equal(resolvedScope, scope);
  assert.equal(new URL(manifest.id, scope).href, scope);
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(icons, [
    { size: '192x192', purpose: 'any', width: 192, height: 192 },
    { size: '512x512', purpose: 'any', width: 512, height: 512 },
    { size: '512x512', purpose: 'maskable', width: 512, height: 512 },
  ]);
});
