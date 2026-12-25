import { generateDescription } from '../lib/descriptionGenerator.ts';
import { fetchBikeComponents } from '../../supabase/functions/_shared/bike-components.ts';

// Read again before writing so a description edited since the list loaded survives.
export async function generateMissingListingDescription(db: any, bikeId: string): Promise<boolean> {
  const { data: bike, error } = await db.from('bikes').select('*').eq('id', bikeId).single();
  if (error) throw error;
  if (!bike) throw new Error('Bike not found');
  if (bike.listing_description != null && bike.listing_description !== '') return false;
  const parts = await fetchBikeComponents(db, bikeId);
  const description = generateDescription({ bike, parts });
  const saved = await db.from('bikes').update({ listing_description: description })
    .eq('id', bikeId).or('listing_description.is.null,listing_description.eq.').select('id');
  if (saved.error) throw saved.error;
  if (!saved.data?.length) throw new Error('Description changed or bike is no longer editable. Refresh and try again.');
  return true;
}