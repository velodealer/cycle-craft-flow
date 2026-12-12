import { useEffect, useState } from 'react';
import { Truck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { parseCustomerAddress } from '@/lib/customerAddress';
import { bookingFailure } from '@/lib/bookingError';
import { Switch } from '@/components/ui/switch';

const empty = { name: '', email: '', phone: '', street: '', city: '', postcode: '', country: 'UK', instructions: '' };
type Buyer = { name: string | null; email: string | null; phone: string | null; address: string | null };

/** Books a Cycle Courier delivery after the sale, e.g. when the customer switches from collection to delivery. */
export default function BookDeliveryDialog({ bikeId, onBooked }: { bikeId: string; onBooked: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [override, setOverride] = useState('');
  const [needsOverride, setNeedsOverride] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [partExchangeBikeId, setPartExchangeBikeId] = useState<string | null>(null);
  const [includePartExchange, setIncludePartExchange] = useState(true);

  useEffect(() => {
    if (!open) return;
    setBuyer(null);
    (async () => {
      const { data } = await supabase
        .from('invoices')
        .select('part_exchange_bike_id, external_owners:external_customer_id(name, email, phone, address)')
        .eq('bike_id', bikeId).eq('type', 'sale')
        .neq('status', 'cancelled')
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      const c = (data as any)?.external_owners as Buyer | undefined;
      setPartExchangeBikeId((data as any)?.part_exchange_bike_id ?? null);
      if (!c) return;
      setBuyer(c);
      const address = parseCustomerAddress(c.address);
      setF((p) => ({
        ...p,
        name: p.name || c.name || '',
        email: p.email || c.email || '',
        phone: p.phone || c.phone || '',
        street: p.street || address.street,
        city: p.city || address.city,
        postcode: p.postcode || address.postcode,
        country: p.country === 'UK' ? address.country : p.country,
      }));
    })();
  }, [open, bikeId]);

  const copyBuyerDetails = () => {
    if (!buyer) {
      toast.warning('No buyer details are saved on the latest sale invoice');
      return;
    }
    const address = parseCustomerAddress(buyer.address);
    setF((p) => ({
      ...p,
      name: buyer.name || '', email: buyer.email || '', phone: buyer.phone || '',
      ...address,
    }));
    if (!address.street || !address.city || !address.postcode) {
      toast.warning('The buyer address is incomplete — fill in the missing fields');
    } else {
      toast.success('Buyer details copied');
    }
  };

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const submit = async () => {
    if (!f.name.trim() || !f.street.trim() || !f.city.trim() || !f.postcode.trim()) {
      toast.error('Name, street, city and postcode are needed');
      return;
    }
    setBusy(true);
    setBookingError('');
    const { data, error } = await supabase.functions.invoke('create-delivery-order', {
      body: {
        bike_id: bikeId,
        receiver_name: f.name.trim(), receiver_email: f.email.trim(), receiver_phone: f.phone.trim(),
        receiver_street: f.street.trim(), receiver_city: f.city.trim(), receiver_postcode: f.postcode.trim(),
        receiver_country: f.country.trim() || 'UK', delivery_instructions: f.instructions.trim(),
        override_reason: override.trim() || undefined,
        ...(includePartExchange && partExchangeBikeId ? { part_exchange_bike_id: partExchangeBikeId } : {}),
      },
    });
    setBusy(false);
    const failure = await bookingFailure(data, error);
    if (failure) {
      if (failure.deferredJobs) setNeedsOverride(true);
      setBookingError(failure.message);
      toast.error(failure.message, { duration: 15000 });
      return;
    }
    toast.success('Delivery booked with Cycle Courier Co');
    if ((data as any)?.part_exchange_error) toast.warning((data as any).part_exchange_error, { duration: 15000 });
    setOpen(false);
    onBooked();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Truck className="mr-1 h-4 w-4" />Book delivery</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Book delivery instead of collection</DialogTitle></DialogHeader>
        <Button type="button" variant="outline" size="sm" onClick={copyBuyerDetails} disabled={!buyer}>
          Copy buyer details &amp; address
        </Button>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label htmlFor="delivery-name">Customer name</Label><Input id="delivery-name" value={f.name} onChange={set('name')} /></div>
          <div><Label htmlFor="delivery-email">Email</Label><Input id="delivery-email" type="email" value={f.email} onChange={set('email')} /></div>
          <div><Label htmlFor="delivery-phone">Phone</Label><Input id="delivery-phone" value={f.phone} onChange={set('phone')} /></div>
          <div className="sm:col-span-2"><Label htmlFor="delivery-street">Street</Label><Input id="delivery-street" value={f.street} onChange={set('street')} /></div>
          <div><Label htmlFor="delivery-city">City</Label><Input id="delivery-city" value={f.city} onChange={set('city')} /></div>
          <div><Label htmlFor="delivery-postcode">Postcode</Label><Input id="delivery-postcode" value={f.postcode} onChange={set('postcode')} /></div>
          <div className="sm:col-span-2"><Label htmlFor="delivery-country">Country</Label><Input id="delivery-country" value={f.country} onChange={set('country')} /></div>
          <div className="sm:col-span-2"><Label>Instructions (optional)</Label><Textarea value={f.instructions} onChange={set('instructions')} /></div>
          {partExchangeBikeId && <div className="sm:col-span-2 flex items-center justify-between gap-3"><Label htmlFor="delivery-part-exchange">Include linked part-exchange collection</Label><Switch id="delivery-part-exchange" checked={includePartExchange} onCheckedChange={setIncludePartExchange} /></div>}
          {needsOverride && (
            <div className="sm:col-span-2">
              <Label htmlFor="delivery-override">Reason to book with postponed jobs open (owner/admin)</Label>
              <Input id="delivery-override" value={override} onChange={(e) => setOverride(e.target.value)} />
            </div>
          )}
        </div>
        {bookingError && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{bookingError}</p>}
        <p className="text-xs text-muted-foreground">The invoice isn't changed. Add a delivery charge to it separately if the customer is paying for delivery.</p>
        <DialogFooter>
          <Button onClick={submit} disabled={busy}>{busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Book delivery</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
