// Only known system-generated messages are translated. Other text stays verbatim.
import type { Translate } from './tabletLocale';

const patterns: [RegExp, string][] = [
  [/^Position quantity: (.+)$/, 'Position quantity: {{0}}'],
  [/^FIFO cost basis: (.+)$/, 'FIFO cost basis: {{0}}'],
  [/^🎙️ Listening stopped \((.+)\)\.$/, '🎙️ Listening stopped ({{0}}).'],
  [/^Promoted to (Intern|Junior|Senior|Tech Lead)! 🎉$/, 'Promoted to {{0}}! 🎉'],
  [/^Hi! I'm (.+), your new desk pet\. Keep me fed, busy and rested!$/, "Hi! I'm {{0}}, your new desk pet. Keep me fed, busy and rested!"],
  [/^Hands-free needs (.+)'s voice: turn on Speak messages in Settings → Voice\.$/, "Hands-free needs {{0}}'s voice: turn on Speak messages in Settings → Voice."],
  [/^🎂 Happy birthday, (.+)!$/, '🎂 Happy birthday, {{0}}!'],
  [/^🎆 Happy New Year (\d{4})!$/, '🎆 Happy New Year {{0}}!'],
  [/^🥚 Egg hunt: (\d+) \/ (\d+) found$/, '🥚 Egg hunt: {{0}} / {{1}} found'],
];

export function tabletSystemText(message: string, t: Translate, locale?: string): string {
  const exact = t(message);
  if (exact !== message || locale !== 'de-DE') return exact;
  for (const [pattern, key] of patterns) {
    const match = pattern.exec(message);
    if (match) return t(key, ...match.slice(1).map((part) => key.startsWith('Promoted') ? t(part) : part));
  }
  const presents = /^🎁 (\d+)\/(\d+) presents opened today(?: · (\d+) stickers?)?$/.exec(message);
  if (presents) {
    const label = t('🎁 {{0}}/{{1}} presents opened today', presents[1], presents[2]);
    return presents[3] ? `${label} · ${t('{{0}} stickers', presents[3])}` : label;
  }
  const hearts = /^💘 Happy Valentine’s Day · (\d+) hearts? on monitors here$/.exec(message);
  if (hearts) return `${t('💘 Happy Valentine’s Day')} · ${t('{{0}} hearts on monitors here', hearts[1])}`;
  const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ledger = /^USD: opening cash (-?\d+\.\d{2}), deposits (-?\d+\.\d{2}), withdrawals (-?\d+\.\d{2}), fill fees (-?\d+\.\d{2}), other cash adjustments (-?\d+\.\d{2})\.$/.exec(message);
  if (ledger) return t('USD: opening cash {{0}}, deposits {{1}}, withdrawals {{2}}, fill fees {{3}}, other cash adjustments {{4}}.', ...ledger.slice(1).map((value) => money.format(Number(value))));
  const bridge = /^Net realized plus gross unrealized, less (-?\d+\.\d{2}) USD of open fees, plus (-?\d+\.\d{2}) USD of other P&L adjustments\.$/.exec(message);
  if (bridge) return t('Net realized plus gross unrealized, less {{0}} USD of open fees, plus {{1}} USD of other P&L adjustments.', ...bridge.slice(1).map((value) => money.format(Number(value))));
  return message;
}
