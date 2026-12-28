// Drives the built web app in a real browser, against its own server and a throwaway
// database, so it never touches restaurant data. Run "npm run build" first.
// Usage: npm run test:browser            all scenarios
//        npm run test:browser -- choice  only scenarios whose name includes "choice"
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const only = process.argv[2];
const port = 3999;
const base = `http://localhost:${port}`;
const temp = mkdtempSync(join(tmpdir(), 'pos-e2e-'));
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
  cwd: resolve(import.meta.dirname, '../backend'),
  env: { ...process.env, PORT: String(port), POS_PIN: '2468', DATABASE_PATH: join(temp, 'pos.sqlite') },
  stdio: 'ignore',
});
process.on('exit', () => {
  server.kill();
  rmSync(temp, { recursive: true, force: true });
});
for (let attempt = 0; ; attempt++) {
  if (server.exitCode !== null || attempt > 50) throw new Error('The test server did not start.');
  if (await fetch(base + '/health').then((r) => r.ok, () => false)) break;
  await new Promise((done) => setTimeout(done, 200));
}

const api = async (m, path, body) => (await fetch(base + '/api' + path, { method: m, headers: { 'content-type': 'application/json', 'x-pos-pin': '2468' }, body: body && JSON.stringify(body) })).json();
const menu = await api('GET', '/menu');
const prod = n => menu.categories.flatMap(c => c.products).find(p => p.nameEn === n);
const mk = (...names) => api('POST', '/orders', { clientRef: Math.random() + '', type: 'takeout', items: names.map(n => ({ variantId: prod(n).variants[0].id, quantity: 1 })) });
const browser = await chromium.launch();
const open = async (tab = 'New order', w = 1280, h = 800) => {
  const c = await browser.newContext({ viewport: { width: w, height: h } }); const p = await c.newPage(); p.setDefaultTimeout(5000);
  p.on('pageerror', e => console.log('  PAGEERR', e.message));
  await p.goto(base); await p.getByLabel('Enter staff PIN').fill('2468'); await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByRole('button', { name: tab, exact: true }).click();
  p.btn = (n, o = {}) => p.getByRole('button', { name: n, ...o });
  p.dish = async (q, label) => { await p.getByLabel('Search dishes').fill(q); await p.btn(label).click(); };
  p.has = t => p.getByText(t).first().waitFor();
  p.order = async n => { await p.btn('Orders', { exact: true }).click(); await p.getByText('#' + n, { exact: true }).click(); };
  return p;
};
const eq = (a, e, m = '') => { if (JSON.stringify(a) !== JSON.stringify(e)) throw new Error(`${m} got ${JSON.stringify(a)} want ${JSON.stringify(e)}`); };
const tests = {
  async 'taps are blocked while sending, then payment opens'() {
    const p = await open(); await p.dish('Pow', /^Pow/);
    await p.route('**/api/orders', async r => { await new Promise(f => setTimeout(f, 900)); await r.continue(); });
    await p.btn(/^Send & pay/).click(); await p.has('Sending…');
    const blocked = await p.btn('Orders', { exact: true }).click({ timeout: 400 }).then(() => false, () => true); eq(blocked, true);
    await p.btn(/Take payment \$15/).waitFor();
  },
  async 'unsent add-ons and a half-entered order come back'() {
    const [x, y] = [await mk('Pow'), await mk('Pow')]; const p = await open();
    await p.dish('egg roll', /^Egg Roll/);
    await p.order(x.orderNumber); await p.btn('Add items').click(); await p.dish('potst', /^Potstickers/);
    await p.order(y.orderNumber); await p.btn('Add items').click(); await p.has(`Adding to order #${y.orderNumber}`);
    await p.btn('Stop adding').click(); await p.btn('Yes').click();
    await p.has(`Adding to order #${x.orderNumber}`); await p.btn(/^Send & pay/).click(); await p.btn('Close').click(); await p.has('Sent! Order');
    eq((await api('GET', '/orders/' + x.id)).items.map(i => i.nameEn), ['Pow', 'Potstickers']);
    await p.btn(/^Send & pay/).click(); await p.btn('Close').click(); await p.waitForTimeout(500);
    eq((await api('GET', '/orders'))[0].items.map(i => i.nameEn), ['Egg Roll']);
  },
  async 'payment follows changes made on another device'() {
    const p = await open(); await p.dish('Pow', /^Pow/); await p.btn(/^Send & pay/).click(); await p.btn('Exact').waitFor();
    const o = (await api('GET', '/orders')).find(o => o.status === 'open' && o.totalCents === 1500 && o.items.length === 1);
    await p.btn('Exact').click();
    await api('POST', `/orders/${o.id}/items`, { clientRef: Math.random() + '', items: [{ variantId: prod('Coca-Cola').variants[0].id, quantity: 1 }] });
    await p.btn(/Take payment \$25/).waitFor(); await p.has('Short by: $10');
  },
  async 'a double tap does not cancel an order'() {
    const o = await mk('Pow'); const p = await open(); await p.order(o.orderNumber);
    await p.btn('Cancel order').dblclick(); await p.waitForTimeout(300); eq((await api('GET', '/orders/' + o.id)).status, 'open');
    await p.btn('Yes').click(); await p.waitForTimeout(400); eq((await api('GET', '/orders/' + o.id)).status, 'voided');
  },
  async 'a lost payment reply still shows the change'() {
    const o = await mk('Potstickers'); const p = await open(); await p.order(o.orderNumber); await p.btn('Take payment').click();
    await p.route('**/pay', async r => { await r.fetch(); await r.abort(); });
    await p.btn('$100', { exact: true }).click(); await p.btn(/Take payment \$45/).click(); await p.getByText('$55', { exact: true }).waitFor();
  },
  async 'sold-out dishes and new prices reach the order panel'() {
    const p = await open(); for (const [q, l] of [['mushroom', /^Mushroom/], ['wonton soup', /^Wonton Soup S/], ['pork', /^Fried Pork/], ['broccoli', /^Hong Kong Broccoli/], ['fried fish', /^Fried Fish/]]) await p.dish(q, l);
    const s = prod('Wonton Soup');
    await api('PUT', `/products/${s.id}`, { nameEn: s.nameEn, nameZh: s.nameZh, variants: s.variants.map((v, i) => ({ id: v.id, priceCents: i ? 3500 : 3000 })) });
    await api('PUT', `/products/${prod('Mushroom').id}/availability`, { available: false });
    await p.btn(/^Send & pay/).click(); const n = p.getByText('That dish is sold out'); await n.waitFor();
    const box = await n.boundingBox(); eq(box.y > 0 && box.y < 800, true, 'notice on screen');
    await p.getByText('Sold out', { exact: true }).last().waitFor();
    await p.btn('Send & pay $210').waitFor();
  },
  async 'the builder keeps the Regular price beside sizes'() {
    const p = await open(); const pick = async () => { await p.btn('Build a dish').click(); await p.btn('Fried Rice', { exact: true }).last().click(); await p.btn('Chicken', { exact: true }).last().click(); };
    await pick(); await p.btn(/^M\s*Set price/).click(); await p.getByLabel('Price', { exact: true }).fill('$40'); await p.btn('Save price & add').click();
    await pick(); await p.btn(/^Regular\s*\$28/).waitFor(); await p.btn(/^M\s*\$40/).waitFor();
  },
  async 'quick kitchen taps on slow Wi-Fi all count'() {
    const o = await mk('Pow', 'Egg Roll', 'Potstickers'); const p = await open('Kitchen');
    await p.getByText('#' + o.orderNumber, { exact: true }).waitFor();
    await p.route('**/api/**', async r => { await new Promise(f => setTimeout(f, 400)); await r.continue(); });
    const card = p.getByText('#' + o.orderNumber, { exact: true }).locator('xpath=../..');
    await card.getByText('1 × Pow').click(); await p.waitForTimeout(150); await card.getByText('1 × Egg Roll').click(); await p.waitForTimeout(1300);
    eq((await api('GET', '/orders/' + o.id)).items.map(i => i.done), [true, true, false]);
  },
  async 'reloading keeps an unsent order, sending clears it'() {
    const p = await open(); await p.dish('Pow', /^Pow/); await p.waitForTimeout(200); await p.reload(); await p.btn(/^Send & pay/).click(); await p.btn('Close').click(); await p.has('Sent! Order');
    await p.waitForTimeout(200); await p.reload(); await p.has('Tap a dish to start');
  },
  async 'phone layout keeps every button on screen'() {
    const o = await mk('Potstickers'); const p = await open('Orders', 390, 800);
    const box = await p.btn('中文').boundingBox(); eq(box.x + box.width <= 390, true);
    await p.getByText('#' + o.orderNumber, { exact: true }).click();
    await p.btn('Take payment').click();
  },
  async 'rice/noodles choice: vegetables, first price, no vegetables'() {
    const p = await open(); await p.btn('Rice & noodles', { exact: true }).click(); await p.btn('Rice/Noodles Beef M $55').click();
    eq(await p.btn(/Add to order/).isEnabled(), false, 'needs rice or noodles');
    await p.btn('Noodles', { exact: true }).click(); await p.btn(/^Chow Mein/).last().click(); await p.btn(/^Chunky Vegetable/).click(); await p.btn('Add to order · $70').waitFor();
    await p.btn('Broccoli · Set price').click(); await p.getByLabel('Broccoli · Price').fill('12'); await p.btn('Save', { exact: true }).click(); await p.btn('Add to order · $82').click();
    await p.btn('Rice/Noodles Beef S $45').click(); await p.btn('Rice', { exact: true }).click(); await p.btn('No vegetables').click(); await p.btn('Add to order · $45').click();
    await p.btn('Send & pay $127').click(); await p.btn('Exact').waitFor();
    const { items } = (await api('GET', '/orders'))[0];
    eq(items.map(i => [i.nameEn, i.modifiers.map(m => m.nameEn)]), [['Noodles Beef', ['Chunky Vegetable', 'Broccoli']], ['Rice Beef', ['No vegetables']]]);
  },
  async 'a dish can be added from its category'() {
    const p = await open(); await p.btn('Meat & seafood').click(); await p.btn('Fish', { exact: true }).click(); await p.btn('Add dish: Fish').click();
    await p.getByLabel('English name').fill('Steam Fish'); await p.getByLabel('Regular').fill('60'); await p.btn('Save', { exact: true }).click(); await p.btn(/^Steam Fish/).click(); await p.btn('Send & pay $60').waitFor();
  },
  async 'clearing asks first and waits for an answer'() {
    const p = await open(); await p.dish('Pow', /^Pow/); await p.btn('Clear order').click(); await p.waitForTimeout(3500);
    await p.btn('No, go back').click(); await p.btn('Send & pay $15').waitFor(); await p.btn('Clear order').click(); await p.btn('Yes').click(); await p.has('Tap a dish to start');
  },
};
let failed = 0;
for (const [name, run] of Object.entries(tests)) {
  if (only && !name.includes(only)) continue;
  try {
    await run();
    console.log('ok  ', name);
  } catch (error) {
    failed++;
    console.log('FAIL', name, '\n    ', error.message.split('\n').slice(0, 4).join(' | '));
  }
}
await browser.close();
process.exit(failed ? 1 : 0);
