/** Chart coordinates for one server-approved comparison group. */
export function strategyScale(values: number[], diverging: boolean) {
  const maximum = Math.max(...values.map(Math.abs)) || 1;
  const step = 10 ** Math.floor(Math.log10(maximum));
  const rounded = Math.ceil(maximum / step) * step;
  const bound = Number.isFinite(rounded) && rounded > 0 ? rounded : maximum;
  const signed = diverging || values.some((value) => value < 0);
  const ticks = signed ? [-bound, -bound / 2, 0, bound / 2, bound] : [0, bound / 4, bound / 2, bound * .75, bound];
  const position = (value: number) => signed ? 50 + 50 * (value / bound) : 100 * (value / bound);
  return { ticks, position };
}
