import { useQuery } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { PartPicture } from './SupplierPartDetails';
import { getSupplierPartDetails } from '@/services/supplierParts';
import { detailEntries, detailPictures } from '@/lib/supplierPricing';

export default function StockPartDetails({ part, hidePrices, location, onOpenChange, onEdit }: {
  part: any; hidePrices: boolean; location: string; onOpenChange: (open: boolean) => void; onEdit: () => void;
}) {
  const details = useQuery({ queryKey: ['stock-part-supplier-details', part?.supplier_price_id, hidePrices],
    queryFn: () => getSupplierPartDetails(part.supplier_price_id), enabled: !!part?.supplier_price_id });
  const photos = [...new Set([...(part?.listing_photos ?? []), part?.image_url, ...detailPictures(details.data)].filter(Boolean))] as string[];
  return <Dialog open={!!part} onOpenChange={onOpenChange}><DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
    <DialogHeader><DialogTitle>{part?.description}</DialogTitle><DialogDescription>Stock part details</DialogDescription></DialogHeader>
    {part && <>
      <div><Button onClick={onEdit}>Edit part</Button></div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div><dt className="text-muted-foreground">Brand</dt><dd>{part.brand || 'Not supplied'}</dd></div>
        <div><dt className="text-muted-foreground">Part number</dt><dd>{part.part_number || 'Not supplied'}</dd></div>
        <div><dt className="text-muted-foreground">Barcode</dt><dd>{part.barcode || 'Not supplied'}</dd></div>
        <div><dt className="text-muted-foreground">Quantity</dt><dd>{part.quantity}</dd></div>
        <div><dt className="text-muted-foreground">Status</dt><dd>{part.stock_status?.replaceAll('_', ' ')}</dd></div>
        <div><dt className="text-muted-foreground">Location</dt><dd>{location}</dd></div>
        {!hidePrices && <><div><dt className="text-muted-foreground">Cost price</dt><dd>{part.cost_price == null ? 'Not supplied' : `£${Number(part.cost_price).toFixed(2)}`}</dd></div><div><dt className="text-muted-foreground">Selling price</dt><dd>{part.sale_price == null ? 'Not supplied' : `£${Number(part.sale_price).toFixed(2)}`}</dd></div></>}
      </dl>
      {part.listing_description && <p className="whitespace-pre-wrap text-sm">{part.listing_description}</p>}
      {photos.length > 0 && <div className="grid grid-cols-2 gap-3">{photos.map((url) => <PartPicture key={url} url={url} alt={part.description} className="h-48 w-full" />)}</div>}
      {part.supplier_price_id && <section className="space-y-2"><h3 className="font-medium">Supplier specifications and description</h3><p className="text-xs text-muted-foreground">Linked to the current supplier record, not a frozen copy from when stock was received.</p>
        {details.isPending ? <p role="status">Loading supplier details…</p> : details.isError ? <div role="alert">Could not load supplier details. <Button variant="outline" onClick={() => details.refetch()}>Retry details</Button></div> : !detailEntries(details.data).length ? <p className="text-sm text-muted-foreground">No extra specifications or description saved in the supplier file.</p> : <dl className="divide-y text-sm">{detailEntries(details.data).map(([key, value]) => <div key={key} className="py-2 grid gap-1 sm:grid-cols-[11rem_1fr]"><dt className="text-muted-foreground">{key}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd></div>)}</dl>}
      </section>}
    </>}
  </DialogContent></Dialog>;
}