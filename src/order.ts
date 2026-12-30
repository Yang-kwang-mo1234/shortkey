import type { Group } from "./data/types";

/** Puts the groups for the app in use first; the rest keep their order. */
export function orderGroups(groups: Group[], bundleId: string | null): Group[] {
  if (bundleId === null) return groups;
  return [
    ...groups.filter((g) => g.bundleId === bundleId),
    ...groups.filter((g) => g.bundleId !== bundleId),
  ];
}
