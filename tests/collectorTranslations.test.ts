import assert from 'node:assert/strict';
import { translations } from '../src/i18n/translations.ts';

function check(base: unknown, translated: unknown, path: string) {
  if (typeof base === 'string') {
    assert.ok(typeof translated === 'string' && translated.trim(), path);
    const fields = (s: string) => s.match(/\{\w+\}/g)?.sort();
    assert.deepEqual(fields(translated), fields(base), path);
    return;
  }
  assert.ok(base && typeof base === 'object' && translated && typeof translated === 'object', path);
  assert.deepEqual(Object.keys(translated).sort(), Object.keys(base).sort(), path);
  for (const [key, value] of Object.entries(base)) {
    check(value, Reflect.get(translated, key), path + '.' + key);
  }
}

for (const lang of ['zh', 'ms'] as const) {
  check(translations.en, translations[lang], lang);
}
console.log('Translation keys and placeholders passed');
