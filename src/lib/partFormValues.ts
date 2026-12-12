/** Optional relations must be SQL null, never the form's empty-string sentinel. */
export function partFormValues<T extends { type?: string; bike_id?: string | null; stripped_from_bike_id?: string | null; storage_bay_id?: string | null }>(values: T) {
  const relation = (value?: string | null) => value?.trim() && value !== 'unassigned' ? value.trim() : null;
  return {
    ...values,
    bike_id: values.type === 'new_fitted' ? relation(values.bike_id) : null,
    stripped_from_bike_id: values.type === 'secondhand_stripped' ? relation(values.stripped_from_bike_id) : null,
    storage_bay_id: relation(values.storage_bay_id),
  };
}