import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// The Playwright server uses an isolated in-memory database, never personal tasks.
test('adds a description-only task, persists across reload, toggles status and deletes', async ({page, request}) => {
  const description = `E2E: ${randomUUID()}`;
  await page.goto('/');
  const app = page.getByRole('region', {name:'To-Dos app'});
  await expect(app.getByRole('heading', {name:'To-Dos', exact:true})).toBeVisible();
  await app.getByRole('textbox', {name:'Description', exact:true}).fill(description);
  await app.getByRole('button', {name:'Add task', exact:true}).click();
  const row = app.getByTestId('todo-row').filter({hasText:description});
  await expect(row.getByTestId('todo-status')).toHaveText('In progress');
  await expect(row.getByText('No finish date')).toBeVisible();
  await row.getByRole('checkbox').check();
  await expect(row.getByTestId('todo-status')).toHaveText('Done');
  await page.reload();
  await expect(row.getByRole('checkbox')).toBeChecked();
  await row.getByRole('checkbox').uncheck();
  await expect(row.getByTestId('todo-status')).toHaveText('In progress');
  await row.getByRole('button', {name:'Delete task', exact:true}).click();
  await row.getByRole('button', {name:'Cancel', exact:true}).click();
  await expect(row).toBeVisible();
  await row.getByRole('button', {name:'Delete task', exact:true}).click();
  await row.getByRole('button', {name:'Delete permanently', exact:true}).click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(row).toHaveCount(0);
  const {todos} = await (await request.get('/api/todos')).json();
  expect(todos.some(todo => todo.description === description)).toBeFalsy();
});

test('requires a Description, accepts a Finish date and renders descriptions as text', async ({page}) => {
  const description = `E2E: <b>${randomUUID()}</b>`;
  await page.setViewportSize({width:390, height:844});
  await page.goto('/');
  const app = page.getByRole('region', {name:'To-Dos app'});
  const input = app.getByRole('textbox', {name:'Description', exact:true});
  const add = app.getByRole('button', {name:'Add task', exact:true});
  await expect(add).toBeEnabled();
  await add.click();
  expect(await input.evaluate(element => element.validity.valueMissing)).toBeTruthy();
  await input.fill('   ');
  await add.click();
  await expect(app.getByRole('alert')).toContainText('Please enter a Description.');
  await input.fill(description);
  const date = app.getByLabel('Finish date', {exact:true});
  await expect(date).toHaveAttribute('placeholder', 'dd/mm/yyyy');
  await date.fill('31/02/2027');
  await add.click();
  await expect(app.getByRole('alert')).toContainText('dd/mm/yyyy');
  await date.fill('15/01/2027');
  await add.click();
  const row = app.getByTestId('todo-row').filter({hasText:description});
  await expect(row.getByText(description, {exact:true})).toBeVisible();
  await expect(row.locator('b')).toHaveCount(0);
  await expect(row.locator('time')).toHaveAttribute('datetime', '2027-01-15');
  await expect(row.locator('time')).toHaveText('Finish: 15/01/2027');
  await page.reload();
  await expect(row.locator('time')).toHaveAttribute('datetime', '2027-01-15');
  await expect(row.locator('time')).toHaveText('Finish: 15/01/2027');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await row.getByRole('button', {name:'Delete task', exact:true}).click();
  await row.getByRole('button', {name:'Delete permanently', exact:true}).click();
  await expect(row).toHaveCount(0);
});

test('network failures do not falsely complete or remove a task and can be retried', async ({page, request}) => {
  const description = `E2E: ${randomUUID()}`;
  const response = await request.post('/api/todos', {data:{description}});
  const {todo} = await response.json();
  try {
    await page.route('**/api/todos', route => route.request().method() === 'GET' ? route.abort() : route.continue());
    await page.goto('/');
    const app = page.getByRole('region', {name:'To-Dos app'});
    await expect(app.getByRole('alert')).toContainText('Couldn’t reach To-Dos');
    await page.unroute('**/api/todos');
    await app.getByRole('button', {name:'Reload tasks'}).click();
    const row = app.getByTestId('todo-row').filter({hasText:description});
    await expect(row).toBeVisible();
    await page.route(`**/api/todos/${todo.id}`, route => route.abort());
    await row.getByRole('checkbox').click();
    await expect(app.getByRole('alert')).toBeVisible();
    await expect(row.getByRole('checkbox')).not.toBeChecked();
    await expect(row.getByTestId('todo-status')).toHaveText('In progress');
    await row.getByRole('button', {name:'Delete task', exact:true}).click();
    await row.getByRole('button', {name:'Delete permanently', exact:true}).click();
    await expect(app.getByRole('alert')).toBeVisible();
    await expect(row).toBeVisible();
    const {todos} = await (await request.get('/api/todos')).json();
    expect(todos.find(item => item.id === todo.id).status).toBe('In progress');
  } finally { await request.delete(`/api/todos/${todo.id}`); }
});
