# Design notes

## Image pipeline

1. The extension host reads both revision URIs with `workspace.fs.readFile`. This keeps Git index and HEAD semantics.
2. The extension host sends the source images to the webview with a unique preparation request ID.
3. The browser decodes both images. If their dimensions match, the browser sends no replacement data. This keeps the original encoded bytes.
4. If image dimensions differ, the browser centers each image on a transparent canvas. The canvas uses the maximum width and height. An odd difference puts the extra pixel on the right or bottom. The browser does not scale the images. Only this case uses PNG data. The viewer still shows the source images and dimensions.
5. The host runs one `odiff` process for each comparison. The host writes both images and the mask output to a temporary directory. The `odiff-bin` library rejects layout differences. It does not crop the mask. The library returns its transparent mask, pixel count, and percentage.

`odiff-bin` is the only runtime dependency. The project has no other native image decoder or pixel-count method. Canvas uses browser image decode and color behavior. The `odiff-bin` library controls alpha behavior. For example, the library can treat transparent and opaque white pixels as equal. The mask does not show or count a change in dimensions alone.

The host links each preparation reply to its request ID. It ignores old replies. The host cancels preparation that has no reply when the webview closes, hides, or reloads. A timeout stops a refresh if the browser does not reply. The host coalesces file and Git state changes during a comparison.

Automatic events use a 2-second throttle. The host compares SHA-256 hashes of the source bytes with the last successful comparison. If the hashes, comparison options, and labels are unchanged, the host skips the comparison. A manual refresh or a webview reload starts a comparison even if the data is unchanged. A failed comparison does not update the saved hashes.

A temporary directory holds the input images and diff output for each job. The host removes the directory after it reads the output or after an error. The host keeps no long-lived process.

## Presentation

`src/ui/viewer.html` is a standalone HTML template. In tsdown, `unplugin-raw/rolldown` imports the template with `?raw`. The extension embeds the template in its bundle. It does not read a template file at runtime. `src/html.ts` replaces explicit placeholders for script and style URIs, the CSP source, and a fresh nonce.

It escapes values for HTML attributes. Tests use a separate bundle of the same renderer. The VSIX does not contain the test bundle.

One webview owns the toolbar, image layout, and footer. `ViewState` holds mode, pan, zoom, Blend, and Split values. `ComparisonState` holds decoded images, metadata, and status. Only `ViewState` goes to VS Code persistence. `BasicState` merges partial updates and sends state changes to listeners. Typed commands connect the toolbar to Fit and Refresh.

Each mode has a component with mount and unmount operations. The modes stay mounted in stacked layouts. Inactive layouts use hidden visibility and cannot receive input or focus. Fit measures only the active layout. The host adds the validated `imgdiff.defaultMode` value to the HTML for each new panel. The webview uses that value unless it has a saved mode.

A webview reload keeps the saved mode. An option change does not replace the selected mode in an open panel. The webview replaces comparison data only after image decode succeeds. A generation check discards older decode results and errors.

The two Side-by-side panes share one scale and pan state. Zoom stays at the cursor. Blend uses premultiplied-alpha Canvas composition. Split clips the two image layers in shared image coordinates. Pixel-diff does not combine either source image with the mask.

The webview centers the source images at the same pixel offsets as the comparison canvas. The checkerboard background appears only in Pixel-diff mode. The host shows one information notification for each successful comparison of different-size images.

The Blend control uses the VS Code native range input style. `accent-color` uses `--vscode-focusBorder`. Labels use `--vscode-descriptionForeground` and the default VS Code font size. The control uses the spacing ramp. Focus uses a 1px `focusBorder` outline with a 2px offset. The webview does not add a custom track or thumb.

The Split divider uses the VS Code split view and sash style. The default separator is 1px and uses `--vscode-panel-border`. It falls back to `editorGroup.border`, then `contrastBorder`. The hit area is 4px. It uses `--vscode-sash-size` when VS Code exports that token.

If VS Code does not export the token, the hit area is 4px. On hover, drag, or keyboard focus, a `--vscode-sash-hover-size` overlay uses `--vscode-sash-hoverBorder`. The default color is `focusBorder`. The separator stays visible through the semi-transparent hover color. The divider has no grip.

Keyboard focus uses the larger highlight instead of an outline. Theme variables set all colors and sizes. During a drag, the document uses `col-resize`. This matches the VS Code macOS sash cursor. CSS uses the cursor on the element below the pointer, even when pointer capture targets the divider.

HTML and CSS use the `image-diff` BEM block. Classes use `image-diff__element` and the `--active`, `--before`, `--after`, `--combined`, and `--dragging` modifiers. IDs are stable script hooks, not CSS selectors. VS Code theme classes are outside the BEM block. VS Code theme variables set UI colors, fonts, borders, and focus indicators.

The BEM block resets VS Code's webview body padding. A shared 8px horizontal gutter aligns the toolbar, captions, Blend controls, and footer. The image viewport reaches the editor edges. The mode toggle stays centered in the full editor width. Zoom controls use a separate right grid column.

In a narrow editor, zoom controls move to a second row. This keeps the toggle in place and prevents overlap.

Control padding uses `--vscode-spacing-size40` or `--vscode-spacing-size80` (4px or 8px). Control corners use `--vscode-cornerRadius-small` (4px). Gutters and other spaces use the same spacing-ramp tokens. VS Code exports these size tokens to its webviews. Pixel fallbacks give older versions equivalent size values.

VS Code has no button-specific padding token. The native button uses the same 4px by 8px padding and 4px radius. Tests do not compare computed styles or CSS values. They examine behavior, state classes, geometry, and image output. Pinned Docker screenshots show appearance.

The native VS Code test examines display and behavior, not VS Code CSS details.

References: [size registry](https://github.com/microsoft/vscode/blob/main/src/vs/platform/theme/common/sizes/baseSizes.ts), [webview size-token export](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/webview/browser/themeing.ts), [native button styles](https://github.com/microsoft/vscode/blob/main/src/vs/base/browser/ui/button/button.css).

Image captions use `workspace.asRelativePath` for the workspace folder that contains the image. For Git captions, the host gets the original path from the revision URI query before it formats the caption. It does not show Git's synthetic URI path. Files outside the workspace keep absolute paths. Caption format does not change the URIs that the host reads or compares.

## Errors and messaging

The webview requests native notifications for decode and display errors. One error handler sets the footer status for host and display errors. Preparation errors reject the host job with the same ID. Filesystem, normalization, and `odiff-bin` errors use the same host report path. The host calls `window.showErrorMessage` and writes details to the ImgDiff output channel.

The footer shows only a neutral comparison status. The host reports each repeated error once until a comparison succeeds.

The webview cannot access the filesystem or start a process. Its CSP allows packaged scripts, packaged styles, and image data URIs only. The normalization bridge accepts PNG data URIs, not filesystem paths. It keeps the original source images separate.

## Git integration

The **Compare with ImgDiff** context-menu command uses the selected Git resource's revision pair or its `vscode.diff` command arguments. **HEAD → index** is a staged comparison. **Index-or-HEAD (`~`) → working tree** is an unstaged comparison. The command keeps Git's original and modified URIs and rename paths.

The menu appears for all Git changes because the SCM menu does not always supply the selected file's extension. The command rejects non-image and unsupported resources. It does not use HEAD as a fallback.

ImgDiff also supplies an optional custom editor for `workbench.diffEditorAssociations`. Without an association or an explicit editor choice, the Source Control menu is the entry point. An association applies to diffs that match its pattern, from any source.

The VS Code tab API does not identify the source of a diff. ImgDiff does not replace native Git tabs based on their URIs alone. It observes tab events only to pair documents that VS Code resolved for the custom editor. This also supports late tab events and either document resolution order.

For a custom diff, Git revision roles identify staged and working-tree pairs. For history refs, Git parent links and merge bases identify ancestor order. If neither rule applies, the pane discovery order stays. A pair of two different files is not a comparison: the tab keeps two single-image previews. A single custom-editor document uses a single-image preview.

## Regression checks

Node tests use the real `odiff` binary. They also examine preparation correlation and cancellation.

The end-to-end suite runs inside a real VS Code workbench through `@vscode/test-cli`. A CDP connection lets the tests read and drive the comparison webview: default mode, active mode button, zoom across mode switches, pixel-diff layout, preview mode, and screenshot capture. `.vscode-test.mjs` sets `PLAYWRIGHT_SKIP_NAVIGATION_CHECK=1` because VS Code webview targets can keep a pending navigation after the frame has rendered, which Playwright 1.66+ waits on before actions.

The VS Code regression test runs in the same container with `@vscode/test-cli`. `.vscode-test.mjs` generates a repository with one committed image and one unstaged change, sets it as the workspace, and passes the Mocha options. The tests run inside the extension host and use the `vscode` API and CDP: they check command registration, the SCM pair conversion, the association-driven conversion, the native fallbacks for two-file diffs and single images, the default mode, the active mode button, zoom across mode switches, the pixel-diff layout, and the preview pane.

One test captures the comparison webview in all four modes. Baselines live in `test/vscode/screenshots/` and are only compared in the pinned Linux container. The capture switches modes through the webview toolbar, waits for two byte-identical frames, and compares with `odiff` at a `0.01` colour threshold.

`scripts/ci.sh` runs the pinned Playwright image as `linux/amd64` with `--init` and `--shm-size=1g`, the repository bind mount, an anonymous volume over `node_modules` to hide host bindings, a bind mount for `.vscode-test`, and a tmpfs `dist`. The wrapper runs `npm ci` on every start and returns bind-mounted outputs to the host user. VS Code is downloaded by the test runner into the bind mount. Volumes exist only on the runner and do not survive between CI jobs. `npm run test:ci` runs the unit and VS Code suites there; `npm run test:update-screenshots` regenerates the baselines. The test does not change the developer's normal profile or Git index.

The official Playwright Ubuntu Noble image generates and compares the visual baselines. `scripts/ci.sh` pins the image by digest and runs it as `linux/amd64`, on Apple Silicon and in Ubuntu CI. This avoids differences in OS, fonts, and renderer architecture. A container binary is not used: CDP connects to the VS Code window.

The Playwright package has the same version as the image. Screenshot tests do not run outside this environment. CI stops outside this environment. A missing screenshot causes a test failure. Only the Docker baseline-update command writes new baselines.

An anonymous volume holds Linux `node_modules`, so the bind-mounted repository cannot hide them. `.vscode-test` is bind-mounted, and CI caches its `vscode-*` directories. A temporary `dist` mount holds build output. The bind mount keeps screenshots and reports in the repository for review and CI artifact upload. `.vscode-test` is a tag-keyed volume for the test profile only, because VS Code comes from the image. CI builds the image with a GitHub Actions layer cache, so `npm ci` and the VS Code download run only when their inputs change.

CI and local runs use the same command. When `CI` is set, the container also runs lint, format, and type checks, so the runner needs no Node installation; only the VS Code download is cached separately.
