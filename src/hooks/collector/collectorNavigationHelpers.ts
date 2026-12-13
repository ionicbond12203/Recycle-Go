import type { NextTurn } from '../../types/collector';

export const stripHtml = (html: string) => html
  .replace(/<\/?(?:div|br|p)\b[^>]*>/gi, ' ')
  .replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ').trim();

export const getIconForManeuver = (maneuver: string | undefined): NextTurn['icon'] => {
  if (!maneuver || typeof maneuver !== 'string') return "arrow-up";
  if (maneuver.includes("uturn")) return maneuver.includes('right') ? 'arrow-u-right-top' : 'arrow-u-left-top';
  if (maneuver.includes("roundabout")) return maneuver.includes('left') ? 'rotate-left' : 'rotate-right';
  if (maneuver.includes("left")) return "arrow-left-top";
  if (maneuver.includes("right")) return "arrow-right-top";
  if (maneuver.includes("merge")) return "call-merge";
  return "arrow-up";
};
