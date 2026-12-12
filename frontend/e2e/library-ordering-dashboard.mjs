/** Real HA dashboard configuration shared by paired captures and journeys. */
export async function ensureOrderingDashboard(api) {
  const path = "velair-ordering";
  if (!(await api.call({ type: "lovelace/dashboards/list" })).some(item => item.url_path === path)) {
    await api.call({ type: "lovelace/dashboards/create", url_path: path, title: "Velair ordering", mode: "storage", show_in_sidebar: false, require_admin: true });
  }
  await api.call({ type: "lovelace/config/save", url_path: path, config: { views: [{
    title: "Ordering", path: "ordering", type: "panel", cards: [{ type: "custom:velair-card", view: "supply-live", supply_id: "living" }],
  }, {
    title: "Compact cards", path: "compact", type: "panel", cards: [{ type: "grid", columns: 3, square: false,
      cards: [0, 1, 2].map(() => ({ type: "custom:velair-card", view: "active-setup" })),
    }],
  }] } });
}
