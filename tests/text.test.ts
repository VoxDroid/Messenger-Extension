import { describe, expect, it, vi } from 'vitest';
import { initials, isSafeKey, paletteLabel, stripUnsafeChars, textOn, threadIdFromHref } from '../src/lib/text';

describe('isSafeKey', () => {
  it('blocks prototype pollution keys and allows normal keys', () => {
    expect(isSafeKey('__proto__')).toBe(false);
    expect(isSafeKey('constructor')).toBe(false);
    expect(isSafeKey('prototype')).toBe(false);
    expect(isSafeKey('123456')).toBe(true);
  });
});

describe('threadIdFromHref', () => {
  it('reads normal and end-to-end encrypted chat links', () => {
    expect(threadIdFromHref('https://www.messenger.com/t/1234567890123456/')).toBe('1234567890123456');
    expect(threadIdFromHref('https://www.messenger.com/e2ee/t/9876543210987654/')).toBe('9876543210987654');
    expect(threadIdFromHref('/t/abc?x=1')).toBe('abc');
  });

  it('returns null for other, malformed, cross-origin, or unsafe links', () => {
    expect(threadIdFromHref('https://www.messenger.com/t/')).toBeNull();
    expect(threadIdFromHref('https://www.facebook.com/')).toBeNull();
    expect(threadIdFromHref('https://evil.example/t/12345/')).toBeNull();
    expect(threadIdFromHref('//evil.example/t/12345/')).toBeNull();
    expect(threadIdFromHref('javascript:alert(1)')).toBeNull();
    expect(threadIdFromHref('http://[invalid/t/123/')).toBeNull();
    expect(threadIdFromHref('/t/__proto__/')).toBeNull();
    expect(threadIdFromHref('   ')).toBeNull();
    expect(threadIdFromHref(null)).toBeNull();
  });
});

describe('initials', () => {
  it('takes the first letter of the first two words', () => {
    expect(initials('weekend plans 🐣🐣')).toBe('WP');
    expect(initials('Lena Morales')).toBe('LM');
    expect(initials('Alex')).toBe('A');
    expect(initials('PC WAREHOUSE')).toBe('PW');
  });

  it('skips punctuation and leading symbols', () => {
    expect(initials('Sam Vega leader - Backlog')).toBe('SV');
    expect(initials('(QA) crew')).toBe('QC');
    expect(initials('#1 fan')).toBe('1F');
  });

  it('handles non-latin letters, grapheme-cluster emoji, and fallback without Intl.Segmenter', () => {
    expect(initials('ñandú éclair')).toBe('ÑÉ');
    expect(initials('🐣🐣')).toBe('🐣');
    expect(initials('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦');
    expect(initials('   ')).toBe('?');

    const origSegmenter = Intl.Segmenter;
    Object.defineProperty(Intl, 'Segmenter', { value: undefined, configurable: true });
    try {
      expect(initials('🐣🐣')).toBe('🐣');
    } finally {
      Object.defineProperty(Intl, 'Segmenter', { value: origSegmenter, configurable: true });
    }
  });

  it('respects max and guards non-positive or NaN limits', () => {
    expect(initials('a b c', 1)).toBe('A');
    expect(initials('Alice', 0)).toBe('');
    expect(initials('Alice', -2)).toBe('');
    expect(initials('Alice', Number.NaN)).toBe('');
  });
});

describe('textOn', () => {
  it('picks readable text for a background', () => {
    expect(textOn('#0866FF')).toBe('#ffffff');
    expect(textOn('#1F1F1F')).toBe('#ffffff');
    expect(textOn('#F7B928')).toBe('#000000');
    expect(textOn('#FFFFFF')).toBe('#000000');
    expect(textOn('nonsense')).toBe('#ffffff');
  });
});

describe('paletteLabel, stripUnsafeChars, and extended thread paths', () => {
  it('maps palette hexes to readable names and returns unknown hex unchanged', () => {
    expect(paletteLabel('#0866ff')).toBe('Blue');
    expect(paletteLabel('#123456')).toBe('#123456');
  });

  it('strips bidi/ZWSP controls while preserving ZWJ emoji clusters', () => {
    expect(stripUnsafeChars('Hello\u200B\u202EWorld')).toBe('HelloWorld');
    expect(stripUnsafeChars('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦');
  });

  it('parses archived, requests, marketplace, and facebook.com/messages/t/ links', () => {
    expect(threadIdFromHref('/archived/t/12345/')).toBe('12345');
    expect(threadIdFromHref('/requests/t/abc_1/')).toBe('abc_1');
    expect(threadIdFromHref('/marketplace/t/999/')).toBe('999');
    expect(threadIdFromHref('https://www.facebook.com/messages/t/777/')).toBe('777');
    expect(threadIdFromHref(`/t/${'a'.repeat(129)}/`)).toBeNull();
  });

  it('caps initials after uppercasing multi-character expansions like ß', () => {
    expect(initials('ß', 1)).toBe('S');
    expect(initials('Alice・Bob')).toBe('AB');
    expect(initials('e\u0301clair')).toBe('É');
  });
});
