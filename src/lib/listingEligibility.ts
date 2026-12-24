// Stages after Cleaning from which a fully photographed bike may be listed.
export const POST_CLEANING_LISTING_STAGES = [
  'inspection',
  'pending_approval',
  'repair',
  'photos',
  'ready',
] as const;

export function isPostCleaningListingStage(status: string): boolean {
  return (POST_CLEANING_LISTING_STAGES as readonly string[]).includes(status);
}
