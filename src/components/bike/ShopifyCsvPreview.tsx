import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { downloadCsv, type CsvResult } from '@/lib/listingCsv';

export default function ShopifyCsvPreview({ result, onCancel, onDownload }: { result: CsvResult; onCancel: () => void; onDownload: () => void }) {
  const [confirmed, setConfirmed] = useState(false);
  const hasWarnings = result.warnings.length > 0;
  return <Dialog open onOpenChange={open => { if (!open) onCancel(); }}><DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
    <DialogHeader><DialogTitle>Check Shopify export</DialogTitle><DialogDescription>Review each bike before downloading. Warnings do not prevent export, but you must acknowledge them.</DialogDescription></DialogHeader>
    <div className="overflow-y-auto space-y-3 pr-1">
      {result.preview.map(p => <section key={p.id} className="rounded-md border p-3 space-y-2" aria-label={p.reference}>
        <h3 className="font-semibold">{p.reference}</h3>
        <dl className="grid grid-cols-[5rem_1fr] gap-x-2 gap-y-1 text-sm"><dt>Type</dt><dd>{p.type || 'Not set'}</dd><dt>Brand</dt><dd>{p.brand || 'Not set'}</dd><dt>Condition</dt><dd>{p.condition || 'Not set'}</dd><dt>Tags</dt><dd className="break-words">{p.tags.join(', ') || 'None'}</dd>{p.cost !== undefined && <><dt>Cost</dt><dd>{p.cost || 'Unknown — left blank'}</dd></>}</dl>
        {p.warnings.length > 0 && <ul className="text-sm text-destructive list-disc pl-4">{p.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
      </section>)}
    </div>
    <p className="text-sm text-muted-foreground">Import the product CSV in Shopify → Products. To update stock for existing products or multiple locations, also import the Inventory CSV in Shopify → Products → Inventory. This replaces available stock at the saved location; it does not add to it.</p>
    {result.inventory ? <p className="text-sm">Inventory: {result.inventory.quantity} per unsold bike at {result.inventory.location}.</p> : <p className="text-sm text-muted-foreground">Save your Shopify location in Settings → Listing Formats → Shopify to enable the Inventory CSV.</p>}
    {hasWarnings && <label className="flex items-start gap-2 text-sm"><Checkbox checked={confirmed} onCheckedChange={v => setConfirmed(v === true)} /><span>I have reviewed the warnings and want to export anyway.</span></label>}
    <DialogFooter className="flex-wrap gap-2"><Button variant="outline" onClick={onCancel}>Cancel</Button><Button variant="outline" disabled={!result.inventory || hasWarnings && !confirmed} onClick={() => result.inventory && downloadCsv(result.inventory.csv, result.inventory.filename)}>Download Shopify Inventory CSV</Button><Button onClick={onDownload} disabled={hasWarnings && !confirmed}>Download Shopify CSV</Button></DialogFooter>
  </DialogContent></Dialog>;
}
