import { strict as assert } from 'node:assert';
import * as vscode from 'vscode';

/** The ImgDiff extension, found by name so the publisher id can change. */
export function extensionUnderTest() {
  const extension = vscode.extensions.all.find((candidate) => candidate.packageJSON.name === 'vscode-imgdiff');

  assert.ok(extension, 'The ImgDiff extension must load');

  return extension;
}
