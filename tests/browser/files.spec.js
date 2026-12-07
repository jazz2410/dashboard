import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// Run only with Playwright's isolated FILES_ROOT, never a personal home directory.
test.beforeEach(({}, testInfo) => {
  if (!testInfo.config.metadata.filesTestRoot) throw new Error('File tests require the isolated FILES_ROOT Playwright configuration.');
});
test('creates a folder and text file, previews safely, and navigates history', async ({ page }) => {
  const folder = `e2e-folder-${randomUUID()}`;
  const filename = 'e2e-note.txt';
  const text = '<script>window.filePreviewExecuted = true</script>\nHello from File Browser.\n' + 'x'.repeat(1200);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const app = page.getByRole('region', { name: 'File Browser app' });
  await expect(app.getByRole('heading', { name: 'File Browser', exact: true })).toBeVisible();
  const breadcrumbs = app.getByRole('navigation', { name: 'File breadcrumbs' });
  await expect(breadcrumbs.getByRole('button', { name: '~', exact: true })).toBeVisible();
  await expect(app.getByRole('button', { name: 'Up', exact: true })).toBeDisabled();
  await app.getByRole('button', { name: 'New folder', exact: true }).click();
  await app.getByRole('textbox', { name: 'Name', exact: true }).fill(folder);
  await app.getByRole('button', { name: 'Create folder', exact: true }).click();
  await app.getByRole('button', { name: `Open folder ${folder}`, exact: true }).click();
  await expect(breadcrumbs.getByRole('button', { name: folder, exact: true })).toBeVisible();
  await expect(app.getByText('This folder is empty.', { exact: true })).toBeVisible();
  await app.getByRole('button', { name: 'New file', exact: true }).click();
  await app.getByRole('textbox', { name: 'Name', exact: true }).fill(filename);
  await app.getByRole('textbox', { name: 'Initial content', exact: false }).fill(text);
  await app.getByRole('button', { name: 'Create file', exact: true }).click();
  await app.getByRole('button', { name: `Preview file ${filename}`, exact: true }).click();
  await expect(app.locator('pre')).toHaveText(text);
  await expect(app.locator('pre script')).toHaveCount(0);
  expect(await page.evaluate(() => window.filePreviewExecuted)).toBeUndefined();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await app.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(app.locator('pre')).toHaveCount(0);
  await expect(app.getByRole('button', { name: 'Up', exact: true })).toBeDisabled();
  await app.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(app.getByRole('button', { name: `Preview file ${filename}`, exact: true })).toBeVisible();
  await app.getByRole('button', { name: 'Forward', exact: true }).click();
  await expect(app.getByRole('button', { name: 'Up', exact: true })).toBeDisabled();
  await app.getByRole('button', { name: `Open folder ${folder}`, exact: true }).click();
  await app.getByRole('button', { name: 'Up', exact: true }).click();
  await expect(app.getByRole('button', { name: 'Up', exact: true })).toBeDisabled();
  await app.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(app.getByRole('button', { name: `Open folder ${folder}`, exact: true })).toBeVisible();
});

test('requires a name, retains duplicate-failure inputs, and toggles real hidden files', async ({ page, request }) => {
  const filename = `e2e-duplicate-${randomUUID()}.txt`;
  const hiddenName = `.e2e-hidden-${randomUUID()}.txt`;
  const original = 'Original content is not overwritten.';
  expect((await request.post('/api/files', { data: { path: '/', name: filename, kind: 'file', content: original } })).status()).toBe(201);
  expect((await request.post('/api/files', { data: { path: '/', name: hiddenName, kind: 'file', content: 'Hidden text' } })).status()).toBe(201);
  await page.goto('/');
  const app = page.getByRole('region', { name: 'File Browser app' });
  await app.getByRole('button', { name: 'New file', exact: true }).click();
  const name = app.getByRole('textbox', { name: 'Name', exact: true });
  const content = app.getByRole('textbox', { name: 'Initial content', exact: false });
  const create = app.getByRole('button', { name: 'Create file', exact: true });
  await create.click();
  expect(await name.evaluate(element => element.validity.valueMissing)).toBeTruthy();
  await name.fill(filename);
  await content.fill('Keep this draft after failure.');
  await create.click();
  await expect(app.getByRole('alert')).toBeVisible();
  await expect(name).toHaveValue(filename);
  await expect(content).toHaveValue('Keep this draft after failure.');
  await expect(create).toBeEnabled();
  await expect(content).toHaveAttribute('maxlength', '2000');
  const response = await request.get('/api/files/preview', { params: { path: `/${filename}` } });
  expect((await response.json()).text).toBe(original);
  await app.getByRole('button', { name: 'Cancel', exact: true }).click();
  const hiddenEntry = app.getByRole('button', { name: `Preview file ${hiddenName}`, exact: true });
  await expect(hiddenEntry).toHaveCount(0);
  await app.getByRole('checkbox', { name: 'Show hidden files' }).check();
  await expect(hiddenEntry).toBeVisible();
  await hiddenEntry.click();
  await expect(app.locator('pre')).toHaveText('Hidden text');
  await app.getByRole('checkbox', { name: 'Show hidden files' }).uncheck();
  await expect(hiddenEntry).toHaveCount(0);
  await expect(app.locator('pre')).toHaveCount(0);
});

test('ignores a delayed preview after navigation and blocks controls during a real save', async ({ page, request }) => {
  const folder = `e2e-race-${randomUUID()}`;
  const file = 'e2e-race-note.txt';
  expect((await request.post('/api/files', { data: { path: '/', name: folder, kind: 'directory' } })).status()).toBe(201);
  expect((await request.post('/api/files', { data: { path: `/${folder}`, name: file, kind: 'file', content: 'Old preview must not return.' } })).status()).toBe(201);
  await page.goto('/');
  const app = page.getByRole('region', { name: 'File Browser app' });
  await app.getByRole('button', { name: `Open folder ${folder}`, exact: true }).click();
  let releasePreview;
  let previewStarted;
  const previewGate = new Promise(resolve => { releasePreview = resolve; });
  const started = new Promise(resolve => { previewStarted = resolve; });
  await page.route('**/api/files/preview?**', async route => {
    const response = await route.fetch();
    previewStarted();
    await previewGate;
    await route.fulfill({ response }).catch(() => {}); // Navigation intentionally aborts this request.
  });
  try {
    await app.getByRole('button', { name: `Preview file ${file}`, exact: true }).click();
    await started;
    await expect(app.getByRole('status')).toContainText('Loading preview');
    await app.getByRole('button', { name: 'Home', exact: true }).click();
    await expect(app.getByRole('button', { name: `Open folder ${folder}`, exact: true })).toBeVisible();
  } finally { releasePreview(); }
  await page.unroute('**/api/files/preview?**');
  await expect(app.locator('pre')).toHaveCount(0);
  await expect(app.getByRole('region', { name: 'File preview' })).toContainText('Select a file');

  let releaseSave;
  let saveStarted;
  const saveGate = new Promise(resolve => { releaseSave = resolve; });
  const saving = new Promise(resolve => { saveStarted = resolve; });
  const newName = `e2e-save-${randomUUID()}.txt`;
  await page.route('**/api/files', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch();
    saveStarted();
    await saveGate;
    await route.fulfill({ response });
  });
  try {
    await app.getByRole('button', { name: 'New file', exact: true }).click();
    await app.getByRole('textbox', { name: 'Name', exact: true }).fill(newName);
    await app.getByRole('button', { name: 'Create file', exact: true }).click();
    await saving;
    await expect(app.getByRole('button', { name: 'Creating…', exact: true })).toBeDisabled();
    await expect(app.getByRole('button', { name: 'Home', exact: true })).toBeDisabled();
    await expect(app.getByRole('button', { name: 'Refresh', exact: true })).toBeDisabled();
    await expect(app.getByRole('checkbox', { name: 'Show hidden files' })).toBeDisabled();
    await expect(app.getByRole('textbox', { name: 'Name', exact: true })).toBeDisabled();
  } finally { releaseSave(); }
  await expect(app.getByRole('button', { name: `Preview file ${newName}`, exact: true })).toBeVisible();
});

test('shows directory connection failures and recovers with Refresh', async ({ page }) => {
  await page.route('**/api/files?**', route => route.abort());
  await page.goto('/');
  const app = page.getByRole('region', { name: 'File Browser app' });
  await expect(app.getByRole('alert')).toContainText('Couldn’t reach File Browser');
  await expect(app.getByRole('button', { name: 'New file', exact: true })).toBeDisabled();
  await page.unroute('**/api/files?**');
  await app.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(app.getByRole('button', { name: 'New file', exact: true })).toBeEnabled();
  await expect(app.getByRole('alert')).toHaveCount(0);
});
