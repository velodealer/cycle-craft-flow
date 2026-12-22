import { hidesFinancials } from './staffRoles.ts';

// These inputs are hidden from mechanic-only staff. Never write their empty
// form defaults back over values that a manager previously recorded.
const PRESERVED_WHEN_HIDDEN = [
  'profit_share_pct',
  'purchase_cost',
  'purchase_vat_treatment',
  'purchase_price',
  'sale_price',
  'collection_cost',
  'delivery_cost',
  'purchase_date',
  'consigned_on',
  'finance_scheme',
  'is_export',
  'consignor_part_exchange_value',
  'consignor_sale_adjustment',
] as const;

export function bikeFormPayloadForRoles(
  payload: Record<string, unknown>,
  roles: readonly string[],
  editing: boolean,
): Record<string, unknown> {
  if (!editing || !hidesFinancials(roles)) return payload;
  const safe = { ...payload };
  for (const key of PRESERVED_WHEN_HIDDEN) delete safe[key];
  return safe;
}
