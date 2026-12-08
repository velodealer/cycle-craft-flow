// Minimal inventory entry; this feature introduces no new personal-data columns.
// Existing export/deletion paths are unchanged.
export const invoicePriceSyncPrivacy = {
  table: 'invoices',
  subjectLinks: ['external_customer_id', 'customer_id'],
  purpose: 'Sales and tax records',
  lawfulBases: ['contract', 'legal obligation'],
  erasure: 'retain where required for accounting obligations',
} as const;