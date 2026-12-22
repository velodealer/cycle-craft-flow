// Minimal inventory entry; this feature introduces no new personal-data columns.
// Existing export/deletion paths are unchanged.
export const mixedStockExchangePrivacy = {
  table: 'parts', subjectLinks: ['part_exchange_invoice_id to invoices.external_customer_id or customer_name'],
  purpose: 'Stock acquisition and exchange sale records', lawfulBases: ['contract', 'legal obligation'],
  erasure: 'existing accounting retention obligations apply; no new customer fields',
} as const;
export const saleDraftPrivacy = {
  table: 'sale_drafts',
  subjectLinks: ['payload.customerId to external_owners.id', 'payload.newCustomer.email', 'payload.newCustomer.phone'],
  purpose: 'Prepare a potential sale and its proposed part exchanges',
  lawfulBases: ['steps prior to contract'],
  erasure: 'delete draft on recorded sale, staff deletion or dealership erasure; abandoned drafts require staff deletion',
} as const;

export const multiplePartExchangesPrivacy = {
  table: 'bikes',
  subjectLinks: ['external_owner_id', 'part_exchange_invoice_id to invoices.external_customer_id'],
  purpose: 'Record each incoming bike and its individual acquisition allowance',
  lawfulBases: ['contract', 'legal obligation'],
  erasure: 'existing invoice and stock retention obligations apply',
} as const;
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
export const purchaseVatPrivacy = { tables: ['parts', 'bikes'], fields: ['purchase_vat_treatment'], purpose: 'Tax and acquisition records', lawfulBases: ['legal obligation', 'contract'], erasure: 'existing accounting retention; no new identity data' } as const;

export const legacyInvestorPrivacy = {
  table: 'investor_legacy_imports', subjectLinks: ['investor_id to profiles.user_id'],
  fields: ['entries', 'removed_indices (append-only exclusion markers; original audit entries retained)'],
  purpose: 'Investor relationship administration and historical financial reporting', lawfulBases: ['contract', 'legal obligation'],
  erasure: 'included in dealership export; cascade on authorised investor/dealership erasure, subject to six-year financial-record retention',
} as const;

export const investorPayoutPrivacy = {
  table: 'investor_payouts', subjectLinks: ['investor_id to profiles.user_id', 'created_by to profiles.user_id'],
  purpose: 'Investor payout administration and financial audit history', lawfulBases: ['contract', 'legal obligation'],
  erasure: 'Included in dealership export; cascade on approved profile/dealership erasure subject to six-year financial-record retention',
} as const;

export const investorAllocationPrivacy = {
  table: 'bike_activity', subjectLinks: ['detail.previous_investor_id and detail.investor_id to profiles.user_id', 'actor_id to profiles.id'],
  purpose: 'Investor allocation and profit split audit history', lawfulBases: ['contract', 'legal obligation'],
  erasure: 'Existing bike activity export/erasure and financial retention requirements apply',
} as const;

export const bikeTrackingDatesPrivacy = {
  table: 'bikes', fields: ['consigned_on'], subjectLinks: ['external_owner_id to external_owners.id'],
  purpose: 'Consignment administration and holding-time reporting', lawfulBases: ['contract', 'legitimate interests'],
  erasure: 'Existing bike export and approved erasure; retain where needed for six-year financial obligations',
} as const;

export const investorStatusPrivacy = {
  table: 'investor_status', subjectLinks: ['investor_id to profiles.user_id', 'updated_by to profiles.user_id'],
  purpose: 'Investor relationship active/inactive administration', lawfulBases: ['contract', 'legitimate interests'],
  erasure: 'included in dealership export; cascade on approved profile/dealership erasure, subject to six-year financial retention where required',
} as const;

export const externalInvestorMembershipPrivacy = {
  table: 'investor_memberships', subjectLinks: ['investor_id to profiles.user_id'],
  purpose: 'Read-only external investment access using an existing account', lawfulBases: ['contract', 'legitimate interests'],
  erasure: 'Included in dealership export; cascade on approved profile or dealership erasure; retain while investment history requires authorised access',
} as const;

// First-login walkthrough: practice records only. The demo customer is a made-up contact with no real person's details.
export const walkthroughDemoPrivacy = {
  table: 'external_owners', fields: ['is_demo'], subjectLinks: ['none: the demo customer is not a real person'],
  purpose: 'Mark walkthrough practice records so they never reach connected services, emails, totals or reports',
  lawfulBases: ['legitimate interests'],
  erasure: 'deleted by Remove demo bike together with the demo bikes, practice sale and invoice',
} as const;
// Dealership setting, but a sole trader's shop address may be their own address.
export const shopAddressPrivacy = {
  table: 'app_settings', fields: ['value where key = shop_address:<business_id>'], subjectLinks: ['business_id to businesses.id'],
  purpose: 'Dealership shop address collected in setup', lawfulBases: ['contract'],
  erasure: 'overwritten by a dealership admin; dealership export and erasure handling to be confirmed at the next privacy audit',
} as const;
