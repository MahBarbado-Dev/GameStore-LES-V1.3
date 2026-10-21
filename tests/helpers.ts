import { expect, type Page } from '@playwright/test';

export async function login(page: Page) {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Preencher' }).click();
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByTestId('catalog-title')).toBeVisible();
}

export async function addToCart(page: Page, code: string, quantity = 1) {
  await page.goto('/');
  const card = page.getByTestId(`product-${code}`);
  await expect(card).toBeVisible();
  for (let i = 1; i < quantity; i += 1) {
    await card.getByTestId('qty-plus').click();
  }
  await expect(card.getByTestId('qty-value')).toHaveText(String(quantity));
  await card.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('toast')).toContainText('adicionado ao carrinho');
}

export async function openCheckout(page: Page) {
  await page.goto('/cart');
  await page.getByTestId('go-checkout').click();
  await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();
  await expect(page.getByTestId('checkout-remaining')).toHaveText(/R\$/);
}

export async function selectSavedAddress(page: Page, label: string) {
  await page.getByTestId(`address-${label}`).check();
  await expect(page.getByRole('radio', { name: new RegExp(label) })).toBeChecked();
}

export async function useSavedCard(page: Page, last4: string) {
  await page.getByTestId(`use-card-${last4}`).click();
}

export async function finalizeOrder(page: Page) {
  const button = page.getByTestId('finalize-order');
  await expect(button).toBeEnabled();
  await button.click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  await expect(page.getByTestId('order-number')).toHaveText(/^PED-\d{4}-\d{4}$/);
  return (await page.getByTestId('order-number').innerText()).trim();
}

export async function expectStatusProcessing(page: Page) {
  await expect(page.getByTestId('order-status').first()).toHaveText('EM PROCESSAMENTO');
}
