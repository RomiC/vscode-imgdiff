import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@vscode/test-cli';
import { dashboardPng, imagePng } from './test/vscode/fixtures/images.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const fixture = join(root, 'test/vscode/.fixture');

function git(...args) {
  return execFileSync('git', ['-C', fixture, ...args], { encoding: 'utf8' });
}

function writeImage(file, color) {
  writeFileSync(file, imagePng(color));
}

function writePng(file, bytes) {
  writeFileSync(file, bytes);
}

// A committed image and one unstaged change, so the Source Control view has a row to drive.
rmSync(fixture, { recursive: true, force: true });
mkdirSync(join(fixture, 'assets'), { recursive: true });
writePng(join(fixture, 'assets/logo.png'), dashboardPng(false));
writeImage(join(fixture, 'assets/other.png'), [0, 255, 0, 255]);
execFileSync('git', ['init', '--quiet', '--initial-branch=main', fixture]);
git('config', 'user.email', 'imgdiff@example.com');
git('config', 'user.name', 'ImgDiff Tests');
git('add', '--', '.');
git('commit', '--quiet', '-m', 'Add images');
writePng(join(fixture, 'assets/logo.png'), dashboardPng(true));

// Settings for the isolated test profile: no chat panel or layout controls, so the editor area is wide and stable.
const userSettings = join(root, '.vscode-test/user-data/User/settings.json');

mkdirSync(join(root, '.vscode-test/user-data/User'), { recursive: true });
writeFileSync(
  userSettings,
  JSON.stringify(
    {
      'chat.disableAIFeatures': true,
      'security.workspace.trust.enabled': false,
      'telemetry.telemetryLevel': 'off',
      'update.mode': 'none',
      'workbench.colorTheme': 'Default Dark Modern',
      'workbench.diffEditorAssociations': { '**/*.png': 'imgdiff.image' },
      'workbench.layoutControl.enabled': false,
      'workbench.secondarySideBar.defaultVisibility': 'hidden',
      'workbench.startupEditor': 'none',
      'workbench.tips.enabled': false
    },
    null,
    2
  )
);

const privileged = typeof process.getuid === 'function' && process.getuid() === 0;
const cdpPort = process.env.IMGDIFF_CDP_PORT ?? '9333';

// oxlint-disable-next-line import/no-default-export
export default defineConfig({
  version: '1.149.0',
  files: 'test/vscode/*.test.ts',
  workspaceFolder: fixture,
  mocha: {
    ui: 'tdd',
    timeout: 60000
  },
  env: {
    // VS Code webview targets keep a pending navigation that Playwright waits on before actions.
    PLAYWRIGHT_SKIP_NAVIGATION_CHECK: '1'
  },
  launchArgs: [
    '--disable-workspace-trust',
    '--skip-welcome',
    '--skip-release-notes',
    `--remote-debugging-port=${cdpPort}`,
    '--remote-debugging-address=127.0.0.1',
    '--window-size=1600,900',
    ...(privileged ? ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] : [])
  ]
});
