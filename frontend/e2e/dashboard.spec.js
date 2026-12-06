import { expect, test } from '@playwright/test';

function dashboardData() {
  const now = Date.now();
  return {
    generated_at: new Date(now).toISOString(),
    cards: {
      total_today: 12,
      total_yesterday: 9,
      threats_today: 4,
      threats_yesterday: 3,
      safe_today: 7,
      safe_yesterday: 5,
      review_today: 1,
      review_yesterday: 1,
    },
    distribution: [
      { category: 'Phishing', count: 2 },
      { category: 'Malware', count: 1 },
      { category: 'Spam', count: 1 },
    ],
    activity: Array.from({ length: 24 }, (_, index) => ({
      start: new Date(now - (23 - index) * 60 * 60 * 1000).toISOString(),
      scans: index % 5,
      threats: index % 3,
    })),
    recent: [],
  };
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/history/dashboard**', (route) => route.fulfill({ json: dashboardData() }));
  await page.goto('/#/dashboard');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.locator('.donut__legend')).toBeVisible();
  await expect(page.locator('.activity__svg')).toBeVisible();
});

test('dashboard chart legends filter their data and activity supports keyboard reading', async ({ page }) => {
  const phishing = page.locator('.donut__legend').getByRole('button', { name: /Phishing: 2 threats/ });
  await phishing.click();
  await expect(phishing).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.donut__slice')).toHaveCount(2);

  const threats = page.getByRole('group', { name: 'Show or hide lines' }).getByRole('button', { name: 'Threats' });
  await threats.click();
  await expect(threats).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.activity__layer')).toHaveCount(1);

  const activityChart = page.locator('.activity__svg');
  await activityChart.focus();
  await activityChart.press('ArrowRight');
  await expect(page.locator('.activity .chart-tooltip')).toContainText('scan');
});

test('dashboard cards and charts fit a phone viewport without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.locator('.dash__cards').evaluate((element) => (
    getComputedStyle(element).gridTemplateColumns.split(' ').length
  ))).toBe(1);

  const sizes = await page.evaluate(() => {
    const activity = document.querySelector('.activity__svg');
    const plot = document.querySelector('.activity__plot');
    return {
      viewport: document.documentElement.clientWidth,
      page: document.documentElement.scrollWidth,
      chart: activity.getBoundingClientRect().width,
      plot: plot.getBoundingClientRect().width,
    };
  });
  expect(sizes.page).toBeLessThanOrEqual(sizes.viewport);
  expect(sizes.chart).toBeLessThanOrEqual(sizes.plot + 1);
});
