import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TradingTablet } from './TradingTablet';

const office = vi.hoisted(() => ({ language: 'de' as 'de' | 'en' }));
vi.mock('../api', () => ({ api: { updateSettings: vi.fn() } }));
vi.mock('./Panel', () => ({ closeOverlay: vi.fn() }));
vi.mock('../i18n', async () => {
  const { createI18n } = await import('../../../shared/i18n/index');
  return {
    useLanguage: () => office.language,
    useT: () => createI18n(office.language).t,
    languageOverride: null,
  };
});

afterEach(() => vi.unstubAllGlobals());

describe('trading dashboard surface', () => {
  it.each([
    ['de', 'Handelsdashboard', 'Strategien', 'Systemstatus'],
    ['en', 'Trading dashboard', 'Strategies', 'System Status'],
  ] as const)('uses the office locale %s for the dashboard sections', (language, title, strategies, status) => {
    office.language = language;
    vi.stubGlobal('window', { location: { search: '' } });
    const markup = renderToStaticMarkup(<TradingTablet />);
    expect(markup).toContain(title);
    expect(markup).toContain(strategies);
    expect(markup).toContain(status);
    expect(markup).toContain('role="tab" aria-selected="true"');
    expect(markup).toContain('class="tablet-language"');
    expect(markup).not.toContain('<iframe');
  });
});
