import { useTabletLocale } from './tabletLocale';
// Shows an independently started local dashboard in its own browser origin.
import { useEffect, useRef, useState } from 'react';
import { tabletDashboardUrl, type TabletDashboardStatus } from '../../../shared/tabletDashboard';
import { closeOverlay } from './Panel';

const captions = {
  'not-configured': 'Set SWARM_TABLET_DASHBOARD_URL on the CubeFarm server to enable this tab.',
  invalid: 'Configure a separate http://127.0.0.1:<port>/ dashboard origin.',
  unavailable: 'Start the local presentation dashboard, then retry.',
};

export function TabletDashboard() {
  const { t } = useTabletLocale();
  const [result, setResult] = useState<TabletDashboardStatus | null>(null);
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const request = new AbortController();
    void fetch('/api/tablet/dashboard', { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Dashboard status unavailable');
        const status: TabletDashboardStatus = await response.json();
        if (!request.signal.aborted) setResult(status);
      })
      .catch(() => {
        if (!request.signal.aborted) setResult({ status: 'unavailable' });
      });
    return () => request.abort();
  }, [attempt]);

  const url = result?.status === 'ready' && tabletDashboardUrl(result.url, location.port);
  const origin = url ? url.origin : null;
  useEffect(() => {
    if (!origin) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin === origin && event.source === frame.current?.contentWindow && event.data === 'cubefarm:tablet-dashboard-escape') {
        closeOverlay();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [origin]);

  if (url) {
    return (
      <iframe
        className="tablet-dashboard-frame"
        ref={frame}
        title={t("Trading dashboard")}
        src={url.href}
        sandbox="allow-scripts allow-same-origin"
        allow="camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; fullscreen 'none'"
        referrerPolicy="no-referrer"
      />
    );
  }
  const status = result?.status === 'ready' ? 'invalid' : result?.status;
  return (
    <div className="phone-scroll tablet-dashboard-status">
      <h3 className="phone-h">{t("Dashboard")}</h3>
      <p role="status">{status ? t(captions[status]) : t("Checking the local dashboard…")}</p>
      {status === 'unavailable' && (
        <button type="button" className="btn btn-small" onClick={() => {
          setResult(null);
          setAttempt((n) => n + 1);
        }}>
          {t("Retry")}
        </button>
      )}
    </div>
  );
}
