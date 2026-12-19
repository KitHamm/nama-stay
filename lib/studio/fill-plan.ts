/** Dogs the regulars book into every session of a slot: capacity minus the slot's targetSpotsLeft, never below 0. */
export function fillCount(capacity: number, targetSpotsLeft: number): number {
	return Math.max(0, capacity - targetSpotsLeft);
}

/**
 * Which regulars (indexes into STUDIO_TEMPLATE.regulars) book into each session of the slot at `slotIndex`: `count`
 * of them, starting at the slot's own index and wrapping, so every slot has its own familiar faces. Throws when the
 * template has fewer regulars than a slot needs, so a broken template fails demo creation loudly.
 */
export function regularsForSlot(slotIndex: number, count: number, regularCount: number): number[] {
	if (count > regularCount) throw new Error(`The fill plan needs ${count} regulars but the template has ${regularCount}`);
	return Array.from({ length: count }, (_, i) => (slotIndex + i) % regularCount);
}
