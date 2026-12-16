/** Seconds on the beach. Camera, dialogue and contact sounds all advance on this clock. */
export const OPENING = {
  sign: 2.2,
  arrival: 5.1,
  order: 6.45,
  service: 8.4,
  invitation: 11,
  end: 13,
} as const;

const cuts = [OPENING.sign, OPENING.arrival, OPENING.service, OPENING.invitation, OPENING.end];
export function nextOpeningShot(t: number): number {
  return cuts.find(at => at > t + .02) ?? OPENING.end;
}
