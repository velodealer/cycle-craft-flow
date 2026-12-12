/** A complete stripped drivetrain or groupset stock item, fitted as one cost line. */
export function isGroupsetStockItem(description: string | null | undefined): boolean {
  return /^\s*(drivetrain|groupset)\s*:/i.test(description ?? '');
}
