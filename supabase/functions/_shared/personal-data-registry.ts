// Minimal inventory entry; this feature introduces no new personal-data columns.
// Existing export/deletion paths are unchanged.
export const invoicePriceSyncPrivacy = {
  table: 'invoices',
  subjectLinks: ['external_customer_id', 'customer_id'],
  purpose: 'Sales and tax records',
  lawfulBases: ['contract', 'legal obligation'],
  erasure: 'retain where required for accounting obligations',
} as const;

export const investorAccountPrivacy = {
  table: 'investor_accounts',
  subjectLinks: ['investor_id to profiles.user_id'],
  purpose: 'Investor capital records and return reporting',
  lawfulBases: ['contract', 'legitimate interests'],
  erasure: 'included in dealership export; deleted with the investor profile or dealership, subject to financial-record retention obligations',
} as const;

export const courierRecoveryPrivacy = {
  table: 'bike_collections',
  subjectLinks: ['bike_id through invoices.external_customer_id or bikes.external_owner_id'],
  purpose: 'Delivery and linked part-exchange collection',
  lawfulBases: ['contract'],
  erasure: 'existing dealership export and erasure rules; retain only while needed for fulfilment and claim obligations',
  processor: 'Cycle Courier Co through the existing dealership connection',
} as const;