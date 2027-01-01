import { toWaNumber } from './reports.service';

describe('toWaNumber', () => {
  it('prefixes 91 to a bare 10-digit mobile', () => {
    expect(toWaNumber('9835841868')).toBe('919835841868');
  });

  it('keeps an already 91-prefixed 12-digit number', () => {
    expect(toWaNumber('919835841868')).toBe('919835841868');
  });

  it('strips spaces, dashes and +91 and keeps the last 10 digits', () => {
    expect(toWaNumber('+91 98358-41868')).toBe('919835841868');
    expect(toWaNumber('098835841868'.replace(/^0/, '0'))).toBe('91' + '98835841868'.slice(-10));
  });

  it('is safe on null/empty', () => {
    expect(toWaNumber(null)).toBe('91');
    expect(toWaNumber('')).toBe('91');
  });
});
