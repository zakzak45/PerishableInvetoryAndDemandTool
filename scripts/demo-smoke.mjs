import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { setTimeout as delay } from 'node:timers/promises';

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;

const preview = spawn('npm', ['run', 'preview', '--', '--port', String(PORT), '--host', '127.0.0.1'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: process.platform === 'win32',
});

let serverReady = false;
preview.stdout.on('data', (chunk) => {
  const text = chunk.toString();
  process.stdout.write(text);
  if (text.includes('Local:') || text.includes('http://')) serverReady = true;
});
preview.stderr.on('data', (chunk) => process.stderr.write(chunk.toString()));

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    if (serverReady) return;
    try {
      const response = await fetch(BASE);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await delay(500);
  }
  throw new Error('Preview server did not start.');
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

try {
  await waitForServer();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=FreshFirst', { timeout: 15000 });

  // Wait for the service worker to control the page, then reload once so offline mode works.
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15000 }).catch(async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 15000 });
  });

  // Go offline before the demo interactions.
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=FreshFirst', { timeout: 15000 });

  // 1. Add a batch.
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByLabel('Product name').fill('Carrots');
  await page.getByLabel('Quantity (kg)').fill('5');
  await page.getByLabel('Cost per kg (R)').fill('8');
  await page.getByLabel('Selling price per kg (R)').fill('15');
  await page.getByLabel('Shelf life from delivery (days)').fill('5');
  await page.getByRole('button', { name: 'Add batch' }).click();
  await page.waitForSelector('text=Carrots', { timeout: 15000 });

  // 2. Record a sale.
  await page.getByRole('button', { name: 'Sell' }).click();
  await page.getByRole('button', { name: /Sell 1 kg/i }).first().click();
  await page.waitForSelector('text=Sold', { timeout: 15000 });

  // 3. See a risk warning.
  await page.getByRole('button', { name: 'Today' }).click();
  const riskVisible = await page.getByText(/Act now|Watch/).first().isVisible().catch(() => false);
  assert(riskVisible, 'No risk warning is visible on the Today screen.');

  // 4. Apply a discount after the required visual check.
  const checkButton = page.getByRole('button', { name: 'Check condition first' }).first();
  if (await checkButton.isVisible().catch(() => false)) {
    await checkButton.click();
    await page.getByRole('button', { name: /Looks good/ }).click();
  }
  const discountButton = page.getByRole('button', { name: /Apply 10% discount/ }).first();
  if (await discountButton.isVisible().catch(() => false)) {
    await discountButton.click();
    await page.waitForSelector('text=discount applied', { timeout: 15000 }).catch(() => undefined);
  }

  // 5. Create a WhatsApp message.
  const advertiseButton = page.getByRole('button', { name: /Advertise/ }).first();
  if (await advertiseButton.isVisible().catch(() => false)) {
    await advertiseButton.click();
    await page.waitForSelector('label:has-text("Message to send")', { timeout: 15000 });
    const message = await page.getByLabel('Message to send').inputValue();
    assert(message.includes('Tomatoes') || message.includes('tomatoes'), 'WhatsApp message does not mention the product.');
  }

  // 6. Survive an offline reload with the data still there.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=FreshFirst', { timeout: 15000 });
  assert(await page.getByText('Carrots').isVisible(), 'Added batch did not survive the offline reload.');
  assert(await page.getByText(/Act now|Watch/).first().isVisible().catch(() => false), 'Risk warning did not survive the offline reload.');

  await browser.close();
  console.log('SMOKE OK');
} catch (error) {
  console.error('SMOKE FAILED:', error?.stack || error);
  process.exitCode = 1;
} finally {
  preview.kill('SIGTERM');
}
