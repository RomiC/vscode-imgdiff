# Changelog

## 1.0.4

- Update `odiff-bin` to 4.5.1.
- Update development dependencies and keep the VS Code webview tests compatible with Playwright 1.66.

## 1.0.3

- Reuse an open comparison tab for the same image revisions instead of a duplicate tab.
- Show Git revisions in comparison titles, preview titles, and image captions.

## 1.0.2

- Add the Windows ARM64 package for VS Code on Windows on Arm.
- Attach the VSIX files to the GitHub release.

## 1.0.1

- Publish the platform packages one after another. Parallel uploads of the same version left only one target on the Marketplace, so macOS and Windows users saw "extension is not available for this platform".

## 1.0.0

First release.

- Compare image revisions from the Git Source Control view with **Compare with ImgDiff**, for staged and unstaged changes.
- Opt in to `workbench.diffEditorAssociations` to turn associated image diffs into ImgDiff comparisons. The native diff tab closes after the comparison opens.
- Four views: side-by-side, blend, split, and transparent pixel-diff. Pan and zoom are shared across modes and restored per panel.
- Order pairs by Git revision roles, then commit ancestry, then pane discovery order. Staged renames keep their two paths.
- Compare with `odiff` once per refresh. Results are cached by content hash, options, and labels, with a two-second refresh throttle.
- Centre images of different sizes on a transparent canvas in the webview. Equal sizes keep the original bytes.
- Show a single-image preview when the `imgdiff.image` editor is selected for one file.
- Add the `imgdiff.defaultMode`, `imgdiff.threshold`, `imgdiff.antialiasing`, and `imgdiff.diffColor` settings.
- Ship platform-specific packages for macOS, Linux, and Windows, because `odiff-bin` includes a native binary.
