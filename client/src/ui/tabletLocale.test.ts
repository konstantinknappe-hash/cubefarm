import { expect, it } from 'vitest';
import { tabletLanguage, translateTablet, type Translate } from './tabletLocale';
import { tabletSystemText } from './tabletMessages';

const german: Translate = (key, ...args) => translateTablet('de-DE', key, ...args);

it('defaults the tablet to German and supports explicitly selected English', () => {
  expect(tabletLanguage(null)).toBe('de-DE');
  expect(tabletLanguage('invalid')).toBe('de-DE');
  expect(tabletLanguage('en')).toBe('en');
  expect(german('Office tablet')).toBe('Büro-Tablet');
  expect(translateTablet('en', 'Office tablet')).toBe('Office tablet');
});

it('keeps names and unknown content intact', () => {
  expect(german('Message {{0}}', 'Morgan')).toBe('Nachricht an Morgan');
  const source = 'Original decision by Morgan: HOLD AAPL';
  expect(tabletSystemText(source, german, 'de-DE')).toBe(source);
});

it('localizes only recognized reconciliation and seasonal messages', () => {
  expect(tabletSystemText('Position quantity: DEMO-A', german, 'de-DE')).toBe('Positionsmenge: DEMO-A');
  expect(tabletSystemText('🎁 1/5 presents opened today · 1 sticker', german, 'de-DE'))
    .toBe('🎁 Heute geöffnete Geschenke: 1 von 5 · Sticker: 1');
  expect(tabletSystemText('🎆 Happy New Year 2027!', german, 'de-DE')).toBe('🎆 Frohes neues Jahr 2027!');
  expect(german('Available cash')).toBe('Verfügbares Guthaben');
});
