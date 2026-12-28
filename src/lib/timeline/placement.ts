/** True if an event on `date` can stand at `position` among the placed dates, oldest first. Events of the same day fit in either order. */
export function fitsAt(placedDates: string[], date: string, position: number): boolean {
  return placedDates.every((placed, i) => (i < position ? placed <= date : placed >= date));
}
