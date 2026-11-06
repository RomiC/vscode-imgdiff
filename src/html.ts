import { randomBytes } from 'node:crypto';
import template from './ui/viewer.html?raw';
import { Mode } from './protocol';

function escapeAttribute(value: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export function viewerHtml(script: string, style: string, cspSource: string, mode: Mode = Mode.SideBySide) {
  const values: Record<string, string> = {
    nonce: randomBytes(18).toString('base64'),
    scriptUri: script,
    styleUri: style,
    cspSource,
    defaultMode: mode
  };

  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!Object.hasOwn(values, key)) {
      throw new Error(`Unknown HTML template placeholder: ${key}`);
    }

    return escapeAttribute(values[key]);
  });
}
