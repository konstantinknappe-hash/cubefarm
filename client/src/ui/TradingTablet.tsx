import { useState } from 'react';
import { api } from '../api';
import { languageOverride, useLanguage, useT } from '../i18n';
import { closeOverlay } from './Panel';
import { TabletLocaleProvider, useTabletLocale } from './tabletLocale';
import { TradingMonitoring, TradingPortfolio } from './trading/TradingPortfolio';
import { TradingStrategies } from './trading/TradingStrategies';

const sections = ['Dashboard', 'Strategies', 'System Status'] as const;

export function TradingTablet() {
  const language = useLanguage();
  return <TabletLocaleProvider officeLanguage={language}><TradingSections /></TabletLocaleProvider>;
}

function TradingSections() {
  const { t, language } = useTabletLocale();
  const officeT = useT();
  const [section, setSection] = useState<(typeof sections)[number]>('Dashboard');
  const [savingLanguage, setSavingLanguage] = useState(false);
  const allowFrame = new URLSearchParams(window.location.search).get('tabletFrame') === '1';

  return <>
    <header className="trading-tablet-header">
      <h2>{officeT('tablet.navigation.title')}</h2>
      <div>
        <select className="tablet-language" aria-label={officeT('core.language.label')}
          title={languageOverride ? officeT('core.language.override') : undefined}
          value={language} disabled={savingLanguage || !!languageOverride}
          onChange={({ currentTarget }) => {
            const next = currentTarget.value === 'en' ? 'en' : 'de';
            setSavingLanguage(true);
            void api.updateSettings({ language: next }).catch(() => undefined).finally(() => setSavingLanguage(false));
          }}>
          <option value="de-DE">{officeT('core.language.de')}</option>
          <option value="en">{officeT('core.language.en')}</option>
        </select>
        <button type="button" className="panel-x" onClick={closeOverlay} aria-label={t('Close tablet')}>✕</button>
      </div>
    </header>
    <nav className="trading-tablet-nav" role="tablist" aria-label={officeT('tablet.navigation.title')}>
      {sections.map((key) => <button key={key} type="button" role="tab" aria-selected={section === key}
        className={`phone-tab ${section === key ? 'phone-tab-on' : ''}`}
        onClick={() => setSection(key)}>{t(key)}</button>)}
    </nav>
    <div className="trading-tablet-content">
      {section === 'Dashboard' && <TradingPortfolio />}
      {section === 'Strategies' && <TradingStrategies />}
      {section === 'System Status' && <TradingMonitoring allowFrame={allowFrame} />}
    </div>
  </>;
}
