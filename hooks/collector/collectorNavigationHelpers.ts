import type { NextTurn } from '../../types/collector';

export const stripHtml = (html: string) => html.replace(/<[^>]*>?/gm, '');

export const getIconForManeuver = (maneuver: string | undefined): NextTurn['icon'] => {
  if (!maneuver) return "arrow-up";
  if (maneuver.includes("left")) return "arrow-left-top";
  if (maneuver.includes("right")) return "arrow-right-top";
  if (maneuver.includes("uturn")) return "arrow-u-left-top";
  if (maneuver.includes("roundabout")) return "rotate-right";
  if (maneuver.includes("merge")) return "call-merge";
  return "arrow-up";
};
