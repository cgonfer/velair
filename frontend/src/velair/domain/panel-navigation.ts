import { PANEL_VIEWS } from "../constants";
import type { TranslationKey } from "../translations";
import type { VelairPanelView } from "../types";
import { panelDestination, type PanelDestination } from "./panel-routes";

export type NavigationGroup = "schedules" | "templates";
export type NavigationGroupMode = "none" | "first" | "second" | "both";
export type IntroStatus = "ineligible" | "pending" | "deferred" | "completed" | "suppressed";
export type IntroOutcome = Extract<IntroStatus, "deferred" | "completed" | "suppressed">;
type GroupSubsection = "default" | "profiles" | "templates" | "presets";
export type PanelTabKey = Exclude<VelairPanelView, "overview">;
export type PanelTabDisplay = "text" | "icon" | "both";
type PinnableView = Exclude<PanelTabKey, NavigationGroup>;
export type MoreShortcutKey = PinnableView | "schedules/default" | "schedules/profiles" | "templates/templates" | "templates/presets";
export type MoreOrderMode = "automatic" | "custom";
export type MoreButtonDisplay = "both" | "icon";

export interface PanelNavigationPreferences {
  pinned_views: PinnableView[];
  groups: Record<NavigationGroup, { mode: NavigationGroupMode; default_subsection: GroupSubsection }>;
  tab_order?: PanelTabKey[];
  tab_display?: Partial<Record<PanelTabKey | "overview", PanelTabDisplay>>;
  more_shortcuts?: MoreShortcutKey[];
  more_order_mode?: MoreOrderMode;
  more_order?: MoreShortcutKey[];
  more_display?: MoreButtonDisplay;
  introduction: IntroStatus;
  show_intro: boolean;
  pin_hint_seen?: boolean;
  show_pin_hint?: boolean;
}

export type PanelNavigationUpdate =
  | { operation: "pin"; view: PinnableView; pinned: boolean }
  | { operation: "set_group"; group: NavigationGroup; mode: NavigationGroupMode }
  | { operation: "set_default"; group: NavigationGroup; subsection: GroupSubsection }
  | { operation: "move_tab"; tab: PanelTabKey; direction: "up" | "down" }
  | { operation: "set_tab_display"; tab: PanelTabKey | "overview"; display: PanelTabDisplay }
  | { operation: "set_more_shortcut"; shortcut: MoreShortcutKey; shown: boolean }
  | { operation: "set_more_order_mode"; mode: MoreOrderMode }
  | { operation: "move_more_shortcut"; shortcut: MoreShortcutKey; direction: "up" | "down" }
  | { operation: "set_more_display"; display: MoreButtonDisplay }
  | { operation: "reset" | "offer_pin_hint" }
  | { operation: "introduction"; action: "offer" | "complete" | "suppress" };

export const NAVIGATION_GROUPS = {
  schedules: {
    label: "navigationSchedulesAndProfiles",
    first: { subsection: "default", label: "defaultSchedules", shortcut: "schedules" },
    second: { subsection: "profiles", label: "profileSchedules", shortcut: "profiles" },
  },
  templates: {
    label: "navigationTemplatesAndPresets",
    first: { subsection: "templates", label: "templates", shortcut: "templates" },
    second: { subsection: "presets", label: "blockPresets", shortcut: "blockPresets" },
  },
} as const;

export const NAVIGATION_CATALOG: ReadonlyArray<{
  label: TranslationKey;
  views: readonly (PinnableView | NavigationGroup)[];
}> = [
  { label: "navigationRoutinesAndSchedules", views: ["schedules", "modes", "templates", "planned-return"] },
  { label: "navigationTemperatureAndComfort", views: ["sensors", "comfort", "preconditioning"] },
  { label: "navigationEquipment", views: ["room-groups", "supply-control"] },
  { label: "navigationSettingsAndSupport", views: ["diagnostics", "settings"] },
];

const PANEL_LABELS: Partial<Record<VelairPanelView, TranslationKey>> = {
  "room-groups": "roomGroups",
  "supply-control": "supplyControl",
  "planned-return": "plannedReturn",
  modes: "modesTitle",
};

export function panelNavigationLabel(view: VelairPanelView): TranslationKey {
  return PANEL_LABELS[view] ?? view as TranslationKey;
}

export function isNavigationGroup(view: VelairPanelView): view is NavigationGroup {
  return view === "schedules" || view === "templates";
}

export interface PanelShortcut {
  id: string;
  label: TranslationKey;
  destination: PanelDestination;
  wholeView?: boolean;
  display?: PanelTabDisplay;
}

interface MovablePanelShortcut extends PanelShortcut {
  key: PanelTabKey;
}

export function movablePanelShortcuts(preferences: PanelNavigationPreferences): MovablePanelShortcut[] {
  const visible = new Map<PanelTabKey, MovablePanelShortcut>();
  for (const view of PANEL_VIEWS) {
    if (view === "overview") continue;
    const display = preferences.tab_display?.[view];
    if (isNavigationGroup(view)) {
      const { mode, default_subsection } = preferences.groups[view];
      if (mode === "none") continue;
      const group = NAVIGATION_GROUPS[view];
      if (mode === "both") {
        visible.set(view, { key: view, id: view, label: group.label, destination: panelDestination(view, default_subsection), wholeView: true, display });
      } else {
        const choice = group[mode];
        visible.set(view, {
          key: view,
          id: choice.subsection === view || choice.subsection === "default" ? view : `${view}-${choice.subsection}`,
          label: choice.shortcut,
          destination: panelDestination(view, choice.subsection),
          display,
        });
      }
    } else if (preferences.pinned_views.includes(view)) {
      visible.set(view, { key: view, id: view, label: panelNavigationLabel(view), destination: panelDestination(view), wholeView: true, display });
    }
  }
  const ordered: MovablePanelShortcut[] = [];
  for (const key of preferences.tab_order ?? []) {
    const shortcut = visible.get(key);
    if (shortcut) {
      ordered.push(shortcut);
      visible.delete(key);
    }
  }
  return [...ordered, ...visible.values()];
}

export function panelShortcuts(preferences?: PanelNavigationPreferences): PanelShortcut[] {
  const defaults = (preferences ? ["overview"] as const : PANEL_VIEWS).map(view => ({
    id: view, label: panelNavigationLabel(view), destination: panelDestination(view), wholeView: true,
    display: preferences?.tab_display?.[view],
  }));
  return preferences ? [...defaults, ...movablePanelShortcuts(preferences)] : defaults;
}

export function activePanelShortcut(shortcuts: PanelShortcut[], destination: PanelDestination): PanelShortcut | undefined {
  return shortcuts.find(shortcut => shortcut.destination.view === destination.view
    && (shortcut.wholeView || shortcut.destination.subsection === destination.subsection));
}

interface MorePanelShortcut extends PanelShortcut {
  id: MoreShortcutKey;
}

export function panelMoreGroups(preferences: PanelNavigationPreferences) {
  const tabs = panelShortcuts(preferences);
  const selected = preferences.more_shortcuts && new Set<string>(preferences.more_shortcuts);
  return NAVIGATION_CATALOG.map(({ label, views }) => {
    const shortcuts = views.flatMap<MorePanelShortcut>(view => {
      if (!isNavigationGroup(view)) return [{ id: view, label: panelNavigationLabel(view), destination: panelDestination(view) }];
      const { first, second } = NAVIGATION_GROUPS[view];
      return [first, second].map(item => ({
        id: `${view}/${item.subsection}` as MoreShortcutKey, label: item.label, destination: panelDestination(view, item.subsection),
      }));
    }).filter(shortcut => (!selected || selected.has(shortcut.id)) && !activePanelShortcut(tabs, shortcut.destination));
    return { label, shortcuts };
  }).filter(group => group.shortcuts.length);
}

export function orderedMoreShortcuts(groups: ReturnType<typeof panelMoreGroups>, preferences: PanelNavigationPreferences) {
  const shortcuts = groups.flatMap(group => group.shortcuts);
  if (preferences.more_order_mode === "custom" && preferences.more_order) {
    const ranks = new Map(preferences.more_order.map((id, index) => [id, index]));
    shortcuts.sort((left, right) => (ranks.get(left.id) ?? ranks.size) - (ranks.get(right.id) ?? ranks.size));
  }
  return shortcuts;
}
