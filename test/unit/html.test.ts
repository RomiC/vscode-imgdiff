import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { viewerHtml } = require('../../dist/test/html.cjs') as {
  viewerHtml(script: string, style: string, cspSource: string, mode?: string): string;
};

describe('html', () => {
  describe('Template', () => {
    test('substitutes resource URIs and shares a fresh nonce between CSP and script', () => {
      const first = viewerHtml('/viewer.js', '/viewer.css', 'https://webview.test');
      const second = viewerHtml('/viewer.js', '/viewer.css', 'https://webview.test');
      const nonce = /<script nonce="([A-Za-z0-9+/=]+)"/.exec(first)?.[1];

      assert.ok(nonce);
      assert.ok(first.includes(`script-src 'nonce-${nonce}'`));
      assert.ok(first.includes('style-src https://webview.test;'));
      assert.ok(first.includes('href="/viewer.css"'));
      assert.ok(first.includes('src="/viewer.js"'));
      assert.ok(first.includes('image-diff__mode-switch'));
      assert.ok(first.includes('data-default-mode="side-by-side"'));
      assert.doesNotMatch(first, /\{\{\w+\}\}/);
      assert.notEqual(/<script nonce="([A-Za-z0-9+/=]+)"/.exec(second)?.[1], nonce);
    });

    test('includes the configured default mode', () => {
      const html = viewerHtml('/viewer.js', '/viewer.css', 'https://webview.test', 'blend');

      assert.ok(html.includes('data-default-mode="blend"'));
    });

    test('escapes resource values as attributes instead of markup', () => {
      const html = viewerHtml(
        '/viewer.js?x=1&y="\'><script>bad()</script>',
        '/style.css?a=1&b=2',
        'https://webview.test'
      );

      assert.ok(html.includes('src="/viewer.js?x=1&amp;y=&quot;&#39;&gt;&lt;script&gt;bad()&lt;/script&gt;"'));
      assert.ok(html.includes('href="/style.css?a=1&amp;b=2"'));
      assert.equal(html.match(/<script\b/g)?.length, 1);
      assert.doesNotMatch(html, /<script>bad\(\)<\/script>/);
    });

    test('substitutes in a single pass even when a URI contains placeholder syntax', () => {
      const html = viewerHtml('/{{nonce}}-$&.js', '/viewer.css', 'https://webview.test');

      assert.ok(html.includes('src="/{{nonce}}-$&amp;.js"'));
    });
  });
});
