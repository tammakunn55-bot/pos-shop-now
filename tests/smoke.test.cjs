const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function loadScript(file, context = {}) {
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  return context;
}

test('database compatibility rejects missing, malformed, old and wrong-major versions', () => {
  const ctx = loadScript('src/config/version.js', { window: {} });
  const version = ctx.window.POS_VERSION;
  assert.equal(version.isDatabaseCompatible('1.2.4'), true);
  assert.equal(version.isDatabaseCompatible('1.2.5'), true);
  assert.equal(version.isDatabaseCompatible('1.2.3'), false);
  assert.equal(version.isDatabaseCompatible('1.1.9'), false);
  assert.equal(version.isDatabaseCompatible('2.0.0'), false);
  assert.equal(version.isDatabaseCompatible(null), false);
  assert.equal(version.isDatabaseCompatible('bad'), false);
});

test('sync queue deduplicates enqueue and retry keeps the same client id', () => {
  const data = new Map();
  const storage = {
    get(key, fallback) { return data.has(key) ? structuredClone(data.get(key)) : fallback; },
    set(key, value) { data.set(key, structuredClone(value)); return true; }
  };
  const ctx = loadScript('src/services/sync-queue.js', { window: {} });
  const queue = ctx.window.POSSyncQueue.create(storage);
  const doc = { cid: 'test-cid-1', total: 120 };
  queue.enqueue(doc);
  queue.enqueue(doc);
  assert.equal(queue.pendingCount(), 1);
  queue.reject(doc, 'offline');
  assert.equal(queue.pendingCount(), 0);
  assert.equal(queue.failed().length, 1);
  assert.equal(queue.retryFailed(0), true);
  assert.equal(queue.pendingCount(), 1);
  assert.equal(queue.peek().cid, 'test-cid-1');
  assert.equal(queue.failed().length, 0);
});

test('release metadata and service worker cache are aligned', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
  assert.equal(manifest.icons.length, 2);
  for (const icon of manifest.icons) assert.equal(fs.existsSync(icon.src.replace(/^\.\//, '')), true);
  const sw = fs.readFileSync('sw.js', 'utf8');
  assert.match(sw, /smart-pos-shell-v1\.6\.5/);
  assert.match(sw, /assets\/icons\/icon-192\.png/);
});

test('database SQL contains guards for return source, payment range and settlement serialization', () => {
  const sql = fs.readFileSync('db/FULL-INSTALL-1.6.3.sql', 'utf8');
  assert.match(sql, /การคืนสินค้าต้องอ้างอิงใบขายต้นทาง/);
  assert.match(sql, /p_paid < 0 or p_paid > v_tot/);
  assert.match(sql, /pg_advisory_xact_lock\(hashtextextended\(p_batch, 0\)\)/);
  assert.match(sql, /from parties where id = p_party for update/);
  assert.match(sql, /delete_pin_state' for update/);
});

test('system health check is read-only and does not post or void test documents', () => {
  const source = fs.readFileSync('src/features/system/system.js', 'utf8');
  assert.match(source, /ตรวจแบบอ่านอย่างเดียว/);
  assert.doesNotMatch(source, /POSApi\.rpc\("post_doc"/);
  assert.doesNotMatch(source, /POSApi\.rpc\("void_doc"/);
});

test('sound module is optional and does not require external audio files', () => {
  const ctx = loadScript('src/features/system/sound.js', { window: {} });
  assert.equal(typeof ctx.window.POSSound.create, 'function');
});
