/* oxlint-disable eslint/no-await-in-loop -- CDP polling and sequential mode captures must wait. */
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { chromium, type Browser, type Frame } from '@playwright/test';
import { compare } from 'odiff-bin';

const CDP_PORT = process.env.IMGDIFF_CDP_PORT ?? '9333';
const CDP_URL = `http://127.0.0.1:${CDP_PORT}`;

async function delay(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function connect(browser: Browser | undefined): Promise<Browser> {
  if (browser) {
    return browser;
  }

  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      return await chromium.connectOverCDP(CDP_URL);
    } catch {
      await delay(100);
    }
  }

  throw new Error(`Cannot attach to the workbench over CDP at ${CDP_URL}`);
}

/** The webview frame whose status matches, once it rendered. */
export async function findFrame(browser: Browser, statusPattern: RegExp): Promise<Frame> {
  for (let attempt = 0; attempt < 300; attempt++) {
    for (const page of browser.contexts().flatMap((context) => context.pages())) {
      for (const frame of page.frames()) {
        if (
          !(await frame
            .locator('body.image-diff')
            .count()
            .catch(() => 0))
        ) {
          continue;
        }

        const status = await frame
          .locator('#status')
          .innerText()
          .catch(() => '');
        const decoded = await frame
          .evaluate(() => {
            const after = document.getElementById('after-image') as HTMLImageElement | null;

            return Boolean(after?.complete && after.naturalWidth > 0);
          })
          .catch(() => false);

        if (decoded && statusPattern.test(status)) {
          return frame;
        }
      }
    }

    await delay(100);
  }

  throw new Error(`No webview frame matched ${statusPattern}`);
}

export function comparisonFrame(browser: Browser) {
  return findFrame(browser, /changed pixels|No pixel differences/);
}

export function previewFrame(browser: Browser) {
  return findFrame(browser, /Image preview/);
}

export async function setMode(frame: Frame, label: string, value: string) {
  await frame.getByRole('button', { name: label, exact: true }).click();

  // waitForFunction relies on rAF polling, which an occluded workbench throttles.
  for (let attempt = 0; attempt < 100; attempt++) {
    const current = await frame.evaluate(() => document.getElementById('viewer')?.dataset.mode ?? '');

    if (current === value) {
      return;
    }

    await delay(50);
  }

  throw new Error(`The ${label} mode did not activate`);
}

/** Waits until two consecutive screenshots are byte-identical, so layout work has settled. */
export async function captureStable(frame: Frame, path: string) {
  let previous: Buffer | undefined;

  for (let attempt = 0; attempt < 30; attempt++) {
    const current = await frame.locator('body').screenshot({ animations: 'disabled' });

    if (previous?.equals(current)) {
      await writeFile(path, current);

      return;
    }

    previous = current;
    await delay(100);
  }

  throw new Error('The comparison view did not stabilize for a screenshot');
}

/**
 * Compares a screenshot with its baseline. Baselines are written and compared only
 * on Linux x64, the platform of the pinned container that renders them.
 */
export async function expectScreenshot(root: string, actual: string, name: string) {
  const baseline = join(root, 'test/vscode/screenshots', `${name}.png`);
  const canonical = process.platform === 'linux' && process.arch === 'x64';

  if (process.env.IMGDIFF_UPDATE_SNAPSHOTS === '1') {
    if (!canonical) {
      throw new Error('Write baselines only on Linux x64, in the pinned container');
    }

    await mkdir(dirname(baseline), { recursive: true });
    await copyFile(actual, baseline);

    return;
  }

  if (!canonical) {
    return;
  }

  if (!existsSync(baseline)) {
    throw new Error(`Missing baseline ${baseline}. Run npm run test:update-screenshots`);
  }

  const diff = join(root, 'test-results/vscode', `${name}.diff.png`);
  const result = await compare(baseline, actual, diff, { threshold: 0.01 });

  assert.ok(result.match, `${name} differs from its baseline: ${diff}`);
}
