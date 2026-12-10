# ImgDiff

> Create by AI 🤖, designed and reviewed by human 👨‍💻.

A VS Code extension for image comparison with `odiff-bin`.

## Views

- **Side-by-side** shows the Before and After images with one zoom and pan state.
- **Blend** uses a slider to show the two images at the same time.
- **Split** uses a vertical divider. The Before image is on the left, and the After image is on the right.
- **Pixel-diff** shows changed pixels on a transparent background and a theme-aware checkerboard.

The controls use the active VS Code theme. This includes light, dark, and high-contrast themes. Scroll to zoom at the cursor. Drag either image to pan. Double-click or select **Fit** to fit the image. Select **100%** to show the original image size.

Use arrow keys on a focused viewport to pan. Use `+` or `-` to zoom. Use `0` to fit. Use arrow keys, Shift+arrow, Home, or End to move the Split divider.

ImgDiff accepts PNG, JPEG, and WebP images. If image sizes differ, the webview centers them on a shared canvas. The Canvas API adds transparent pixels without a scale change. ImgDiff shows an information notification when it compares images of different sizes. The `odiff-bin` library creates the diff mask and statistics.

The `odiff-bin` alpha compositing can compare transparent and opaque white pixels as equal. Identical images produce an empty transparent canvas in Pixel-diff mode. Only Pixel-diff shows the checkerboard background. VS Code toast notifications show errors. The webview does not show an error banner.

## Screenshots

Side-by-side:

![Side-by-side mode](docs/screenshots/side-by-side-mode.webp)

Blend:

![Blend mode](docs/screenshots/blend-mode.webp)

Split:

![Split mode](docs/screenshots/split-mode.webp)

Pixel-diff:

![Pixel-diff mode](docs/screenshots/pixel-diff-mode.webp)

## Open a comparison

In Source Control, right-click a modified image. Select **Compare with ImgDiff**.

The menu appears for all Git changes, but ImgDiff accepts only supported image pairs. Without an editor association, ordinary image opens and diffs do not open ImgDiff.

- **Staged Changes:** ImgDiff compares committed **HEAD** with the staged index. It does not use the working-tree file.
- **Changes:** ImgDiff compares the staged index with the working tree. If the image has no staged change, ImgDiff compares **HEAD** with the working tree.

The built-in Git extension supplies the revision URIs. ImgDiff does not pair files by name or time. File or Git state changes schedule an automatic refresh. ImgDiff compares the images again only if their data, comparison options, or labels change. Automatic events use a 2-second throttle.

Select **Refresh** to compare both images immediately, even if their data is unchanged.

ImgDiff does not compare added or deleted files unless both revisions contain an image. ImgDiff does not compare Git LFS pointers or animated images. ImgDiff runs in the workspace extension host. You cannot use ImgDiff in VS Code for the Web.

For Remote SSH or containers, install ImgDiff in that host. Enable Workspace Trust before you use ImgDiff.

## Associate image diffs

To open specific image diffs in ImgDiff, add a diff-editor association to VS Code settings. For example:

```json
{
  "workbench.diffEditorAssociations": {
    "**/assets/logo.png": "imgdiff.image"
  }
}
```

Use `*.{png,jpg,jpeg,webp}` instead to associate all supported image formats. The association can open diffs from outside Source Control. It does not change the editor for ordinary image opens.

For a diff of two different files, the pattern must match both files. VS Code does not expose their side order to the custom editor, and ImgDiff does not compare two different files. The diff stays as two single-image previews. Git revision pairs of one file use their revision roles or commit history to decide Before and After.

VS Code also offers ImgDiff as an optional editor for a single image. If you select it, ImgDiff shows a single-image preview. A diff-editor association alone does not select it for single images.

## Settings

| Setting                | Default        | Purpose                          |
| ---------------------- | -------------- | -------------------------------- |
| `imgdiff.defaultMode`  | `side-by-side` | Default mode for new comparisons |
| `imgdiff.threshold`    | `0`            | Color-difference threshold (0–1) |
| `imgdiff.antialiasing` | `false`        | Ignore antialiased pixels        |
| `imgdiff.diffColor`    | `#ff3366`      | Changed-pixel color              |

The `imgdiff.defaultMode` values are `side-by-side`, `blend`, `split`, and `pixel-diff`. The option applies to new comparison panels. It does not change the mode in an open panel. The panel keeps its selected mode after a webview reload.

## Development

Use Node **22.18+ (22.x)**, **24.11+ (24.x)**, or **26+**.

```sh
npm ci
npm run build
```

Press **F5** in VS Code to open an Extension Development Host. Then select **Compare with ImgDiff** for an image change in Source Control.

`npm run watch` watches the TypeScript bundles and imported HTML template.

Dependabot checks npm and GitHub Actions monthly, with a three-day cooldown after a release. PRs are assigned to `RomiC` and labelled `dependencies` and `dx`, matching the other projects. It does not update `@types/vscode`: `vsce` rejects types newer than `engines.vscode`, so bump both by hand with a minimum VS Code change.

After you change CSS, run `npm run build` again.

The build uses **tsdown** for the CommonJS extension host and IIFE webview. The **oxlint** and **oxfmt** configs use [RomiC/rsql-builder](https://github.com/RomiC/rsql-builder) as a base. The boolean-cast option follows the installed oxlint API. Node uses its built-in TypeScript support and `node:test` to run the unit tests. This project does not use `tsx`.

The only runtime dependency is `odiff-bin`. Browser APIs prepare images. The project does not use a second native image library.

The webview uses BEM classes such as `image-diff__element--modifier`. IDs serve only as script hooks. The markup is in `src/ui/viewer.html`. At build time, `unplugin-raw/rolldown` imports the markup. `src/html.ts` adds escaped resource URIs, the CSP source, and a fresh nonce.

A tsdown bundle supplies the renderer fixture for Node tests. `tsdown.test.config.ts` builds this test bundle and the test bundles for `src/lib/`. These bundles are not in the VSIX.

```sh
npm run check
npm run lint
npm run format:check
npm test
```

## Test commands

Four commands cover the test surface:

| Command                           | Scope                                                                  |
| --------------------------------- | ---------------------------------------------------------------------- |
| `npm test`                        | unit tests only, in Node                                               |
| `npm run test:vscode`             | VS Code suite on the host                                              |
| `npm run test:ci`                 | unit and VS Code suites in the pinned container, including screenshots |
| `npm run test:update-screenshots` | regenerates the VS Code screenshot baselines in the container          |

The container is needed for the last two only, because the screenshot baselines must come from one fixed Linux environment.

### Inside the container

`scripts/ci.sh` runs the pinned Playwright image directly, with no custom image to build. Without arguments it runs the unit and VS Code suites; with `IMGDIFF_UPDATE_SNAPSHOTS=1` it rewrites the screenshot baselines. It sets `--platform linux/amd64`, `--shm-size=1g`, and `--init`, mounts the repository at `/work`, shadows the host `node_modules` with an anonymous volume, bind-mounts `.vscode-test`, and puts `/work/dist` on tmpfs.

`npm ci` runs at the start of every container run, about 7 seconds. The anonymous volume exists only to hide the host `node_modules`, whose native bindings belong to another platform. It is removed with the container.

`npm run test:ci` runs the default command. The wrapper returns `.vscode-test`, `test-results`, and the fixture to the host user, so caching and artifact upload can read them. Chromium prints D-Bus warnings because the container has no session or system bus; they are harmless noise.

`npm run test:update-screenshots` is the same script with `IMGDIFF_UPDATE_SNAPSHOTS=1`. In that mode the container builds and runs only the screenshot test, so the baselines are rewritten without running the rest of the suites.

Do not run two container commands at once: they share the `.vscode-test` directory.

CI runs on pull requests only, in one container run: when `CI` is set, `scripts/ci.sh` adds lint, format, and type checks in front of the unit and VS Code suites. Nothing installs Node on the runner; `actions/cache` stores only the VS Code download in `.vscode-test/vscode-*`.

A browser binary is not used. The image supplies Node, fonts, and Xvfb; CDP connects to the VS Code window itself.

### VS Code suite

The suite uses `@vscode/test-cli` and `@vscode/test-electron`. The runner downloads the pinned VS Code version and runs Mocha tests inside the extension host. A CDP connection lets the tests read and drive the webview.

`.vscode-test.mjs` generates `test/vscode/.fixture/` on every run: a Git repository with one committed image and one unstaged change. It sets that folder as the test workspace and passes the Mocha options. The tests check:

- the `imgdiff.compare` command is registered;
- an SCM resource pair opens exactly one comparison tab;
- a two-file diff stays as two previews even when both files match a diff association;
- a one-file diff converts through `workbench.diffEditorAssociations`, and the native tab closes;
- a single image open stays native;
- every comparison starts in the configured default mode;
- one mode is active, with a single pressed mode button;
- the zoom level survives a mode switch;
- pixel-diff hides the colour layouts;
- the `imgdiff.image` editor shows one preview pane.

`npm run test:vscode` runs the suite on the host and downloads VS Code into `.vscode-test/`, which is ignored by Git. The container bind-mounts that directory, so the Linux build is reused between runs.

CI builds the image with `docker/build-push-action` and a GitHub Actions layer cache. A separate `actions/cache` step stores `.vscode-test/vscode-*`, keyed by the operating system and `.vscode-test.mjs`, so the VS Code download happens once per version.

The suite changes only the isolated test profile, never your user settings or Git index.

## VS Code screenshots

One test captures the comparison webview in all four modes. Baselines are in `test/vscode/screenshots/`, for example `mode-split.png`.

- Baselines are written and compared only on Linux x64, the platform of the pinned container. Elsewhere the screenshots go to `test-results/vscode/` as diagnostics.
- The workbench launches with `--remote-debugging-port`, default `9333`. Set `IMGDIFF_CDP_PORT` to change it.
- Each capture waits for two byte-identical frames, so layout work has settled.
- Comparison uses `odiff` at a `0.01` colour threshold.

To change the UI, regenerate the baselines and review the PNG diffs before you commit:

```sh
npm run test:update-screenshots
```

Baseline file names have no platform suffix. CI does not update baselines; a missing or different baseline fails the test. CI uploads `test-results/` as an artifact.

## Local VSIX

Native binaries vary by platform. `odiff-bin` installs one `@odiff/*` package per platform, so package on the target platform.

For Apple Silicon:

```sh
npm run package -- --target darwin-arm64 -o vscode-imgdiff-darwin-arm64.vsix
code --install-extension ./vscode-imgdiff-darwin-arm64.vsix
```

For a different platform, use its VS Code target, such as `darwin-x64`, `linux-x64`, `linux-arm64`, `win32-x64`, or `win32-arm64`. Reload VS Code after you install the package.

## Publishing

Releases are published from GitHub. Create a release whose tag matches the version, for example `v1.0.0` for `"version": "1.0.0"` in `package.json`. The `publish.yml` workflow then builds one VSIX per target, publishes it to the Marketplace, and attaches it to the release.

Targets: `darwin-arm64`, `darwin-x64`, `linux-x64`, `linux-arm64`, `win32-x64`, and `win32-arm64`. Each target runs on a matching runner, because the VSIX must contain that platform's `@odiff` binary. `win32-arm64` uses the `windows-11-arm` runner.

Publishing uses Marketplace **Trusted Publishing** with OpenID Connect, so no PAT is stored. Create the policy once:

1. Open the publisher management page and select the `RomiC` publisher.
2. Select **Trusted Publishing** and create a policy.
3. Enter repository owner `RomiC`, repository `vscode-imgdiff`, workflow `publish.yml`, and leave environment empty.

The first successful token exchange activates the policy. The workflow requests an OIDC token through `id-token: write` and publishes with `vsce publish --oidc`.

See [the design notes](docs/design.md) for implementation decisions and trade-offs.
