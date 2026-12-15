/** Short dashboards scroll the whole section. Taller ones retain their panel scrollers. */
export function dashboardScrollOwner(panel: HTMLElement | null | undefined): HTMLElement | null {
  if (!panel) return null;
  if (getComputedStyle(panel).overflowY !== 'visible') return panel;
  return panel.closest<HTMLElement>('.strategy-page') ?? panel;
}
