import type { Group } from "./data/types";

/** 쓰던 앱의 묶음을 맨 앞으로 옮긴다. */
export function orderGroups(groups: Group[], bundleId: string | null): Group[] {
  const isCurrent = (g: Group) => bundleId !== null && g.bundleId === bundleId;
  return [...groups.filter(isCurrent), ...groups.filter((g) => !isCurrent(g))];
}
