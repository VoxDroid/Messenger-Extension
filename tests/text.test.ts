import { describe, expect, it } from 'vitest';
import { initials, textOn, threadIdFromHref } from '../src/lib/text';

describe('threadIdFromHref', () => {
  it('reads normal and end-to-end encrypted chat links', () => {
    expect(threadIdFromHref('https://www.messenger.com/t/1234567890123456/')).toBe('1234567890123456');
    expect(threadIdFromHref('https://www.messenger.com/e2ee/t/9876543210987654/')).toBe('9876543210987654');
    expect(threadIdFromHref('/t/abc?x=1')).toBe('abc');
  });

  it('returns null for other links', () => {
    expect(threadIdFromHref('https://www.messenger.com/t/')).toBeNull();
    expect(threadIdFromHref('https://www.facebook.com/')).toBeNull();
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

  it('handles non-latin letters and emoji-only names', () => {
    expect(initials('ñandú éclair')).toBe('ÑÉ');
    expect(initials('🐣🐣')).toBe('🐣');
    expect(initials('   ')).toBe('?');
  });

  it('respects the max', () => {
    expect(initials('a b c', 1)).toBe('A');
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
