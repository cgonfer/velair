import type { ScheduleResponse } from "../types";

/** A delayed mutation reply must not replace a newer subscription snapshot. */
export function libraryOrderResponseIsCurrent(response: ScheduleResponse, current?: ScheduleResponse): boolean {
  return response.configuration_revision !== undefined && response.configuration_revision >= (current?.configuration_revision ?? 0);
}

/** Move one display identity without mutating resources or their memberships. */
export function movedLibraryIds(ids: readonly string[], id: string, direction: -1 | 1): string[] | undefined {
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) return undefined;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Reorder visible saved rows without committing draft additions/removals. */
export function movedLibrarySubsetIds(ids: readonly string[], visible: readonly string[], id: string, direction: -1 | 1): string[] | undefined {
  const moved = movedLibraryIds(visible, id, direction);
  if (!moved) return undefined;
  const shown = new Set(visible);
  let index = 0;
  return ids.map(key => shown.has(key) ? moved[index++] : key);
}

/** Draft values stay intact; saved resources define presentation, new drafts follow. */
export function libraryItemsInOrder<T>(items: readonly T[], order: readonly string[], identity: (item: T) => string): T[] {
  const positions = new Map(order.map((id, index) => [id, index]));
  return [...items].sort((left, right) => (positions.get(identity(left)) ?? order.length) - (positions.get(identity(right)) ?? order.length));
}
