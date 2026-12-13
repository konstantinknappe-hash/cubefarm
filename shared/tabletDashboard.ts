// The optional tablet dashboard is an explicit, separate IPv4 loopback origin.
export type TabletDashboardStatus =
  | { status: 'not-configured' | 'invalid' | 'unavailable' }
  | { status: 'ready'; url: string };

export function tabletDashboardUrl(value: string, officePort: string): URL | null {
  const match = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/?$/.exec(value);
  if (!match) return null;
  const port = Number(match[1]);
  if (port < 1024 || port > 65535 || port === 4317 || port === 5317 || port === Number(officePort)) return null;
  return new URL(value);
}
