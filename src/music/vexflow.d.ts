/**
 * Ambient type shim for VexFlow 4 — cast-isolation boundary.
 *
 * VexFlow 4 ships its own TypeScript declarations via the package `types` field
 * (build/types/entry/vexflow.d.ts). No module augmentation is required.
 *
 * Contract
 * ─────────
 *  • Every `as` cast touching a VexFlow value is isolated in
 *    src/components/StaffAnswerInterface.tsx inside `staffPositionToBaseMidi()`.
 *    No other file may contain raw VexFlow `as` casts or `!` assertions.
 *
 *  • noUncheckedIndexedAccess note: VexFlow geometry accessors (getYForLine,
 *    getSpacingBetweenLines, getNoteStartX, getNoteEndX, getY) already return
 *    concrete `number` in VexFlow's own declarations — no augmentation needed.
 *    The one array-index `as number` cast lives in `staffPositionToBaseMidi`,
 *    which is the sole bounded lookup boundary for the TREBLE_BASE table.
 */

// VexFlow's bundled declarations are loaded automatically via the package
// `types` field. This export exists only to make the file a valid TS module.
export {};
