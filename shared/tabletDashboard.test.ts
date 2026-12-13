import { describe, expect, it } from 'vitest';
import { tabletDashboardUrl } from './tabletDashboard.ts';

describe('tablet dashboard URL', () => {
  it('accepts and normalizes a separate IPv4 loopback origin', () => {
    expect(tabletDashboardUrl('http://127.0.0.1:8765', '6317')?.href).toBe('http://127.0.0.1:8765/');
  });

  it.each([
    'http://127.0.0.1:6317/',
    'http://127.0.0.1:4317/',
    'http://127.0.0.1:5317/',
    'http://127.0.0.1:80/',
    'http://127.0.0.1:65536/',
    'http://127.0.0.1/',
    'http://127.0.0.1:8765/activity.json',
    'http://127.0.0.1:8765/?x=1',
    'http://127.0.0.1:8765/#fragment',
    'http://127.0.0.1:8765@outside.example/',
    'http://user:pass@127.0.0.1:8765/',
    'https://127.0.0.1:8765/',
    'http://localhost:8765/',
    'http://2130706433:8765/',
    'http://0.0.0.0:8765/',
    'http://outside.example:8765/',
    'http://127.0.0.1:8765/\n',
  ])('rejects %s', (value) => {
    expect(tabletDashboardUrl(value, '6317')).toBeNull();
  });
});
