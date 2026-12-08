/**
 * VAT wording printed on a customer invoice.
 *
 * An export sale is zero-rated: the customer pays no VAT, so the invoice must
 * say so plainly instead of silently showing a blank VAT line.
 */

export interface InvoiceVatFlags {
  /** True when the sale was raised as an export (no VAT charged). */
  is_export?: boolean;
  /** VAT amount returned by the accounting system, in the invoice currency. */
  tax?: number;
}

export interface InvoiceVatNote {
  /** Short headline printed on the invoice. */
  headline: string;
  /** Explanatory sentence shown under the headline. */
  detail: string;
  /** Text shown in the VAT row of the totals block. */
  vatRow: string;
}

/** The export notice, or null when the invoice carries no export flag. */
export function invoiceVatNote(inv: InvoiceVatFlags): InvoiceVatNote | null {
  if (!inv.is_export) return null;
  return {
    headline: 'No VAT charged — export sale',
    detail: 'This sale is zero-rated for VAT (0%) because the goods are being exported. No VAT has been added to the prices shown.',
    vatRow: 'Not applicable — export (0%)',
  };
}
