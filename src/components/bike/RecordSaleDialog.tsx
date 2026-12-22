import { useEffect, useMemo, useState } from 'react';
import { openWorkshopJobs, type OpenJob } from '@/lib/deferredJobs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { logActivity, money } from '@/lib/activity';
import { toast } from 'sonner';
import { syncInvoice } from '@/lib/quickbooks';
import { trySyncXeroInvoice } from '@/lib/xero';
import { emailInvoice, invoicePath } from '@/lib/invoiceEmail';
import { useVatRegistered } from '@/hooks/useVatRegistered';
import SpokesLookup from '@/components/management/SpokesLookup';
import { addressLines, parseCustomerAddress } from '@/lib/customerAddress';
import PurchaseVatFields from '@/components/management/PurchaseVatFields';
import { partExchangeAutofill, partExchangeCatalogFields } from '@/lib/partExchangeSpokes';
import { BIKE_TYPES } from '@/lib/bikeSpec';
import IncomingExchangeItems from '@/components/management/IncomingExchangeItems';
import { exchangeAllowance, exchangeItemError, exchangePayload, type IncomingExchangeItem } from '@/lib/mixedPartExchange';
import { syncExchangePurchases } from '@/lib/exchangePurchases';
import { bookingFailure } from '@/lib/bookingError';
import { partExchangeAllowanceTotal, validatePartExchangeAllowances, restorePartExchangeEntries, standalonePartExchangeIds, consignorCredit, consignorCreditTotal, consignorCreditError, consignorSaleSplit, consignorValuePayload } from '@/lib/salePartExchanges';
import {
  describeLinkResult,
  saveCatalogBike,
  upsertComponentsForBike,
  type MappedBike,
} from '@/lib/spokes';

interface RecordSaleDialogProps {
  isOpen: boolean;
  onClose: () => void;
  bike: any;
  onSuccess: () => void;
  /** Part exchange already taken in (e.g. from a submission): reuse that bike instead of creating one. */
  prefill?: { customerId?: string | null; partExBikeId: string; make: string; model: string; value: number };
  /** Customer selected on the quote that created this build. */
  initialCustomerId?: string | null;
}

interface ExternalOwner {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
}

import { DEMO_SAMPLE } from '@/lib/walkthroughContent';

const NEW_CUSTOMER = '__new__';

const emptyPartExchange = (): PartExchangeEntry => ({
  make: '', model: '', year: '', frame_number: '', size: '', colour: '', bike_type: '', value: '', consignorValue: '',
  finance_scheme: 'margin_scheme', purchase_vat_treatment: 'margin_scheme', bikeId: null, spokesFill: null,
});
interface PartExchangeEntry {
  make: string; model: string; year: string; frame_number: string; size: string; colour: string;
  bike_type: string; value: string; consignorValue?: string; finance_scheme: 'margin_scheme' | 'vat_qualifying'; purchase_vat_treatment?: 'standard_20' | 'margin_scheme' | 'no_vat'; bikeId: string | null;
  spokesFill: { raw: { id?: string | null }; mapped: MappedBike; size: string | null } | null;
}


export default function RecordSaleDialog({ isOpen, onClose, bike, onSuccess, prefill, initialCustomerId }: RecordSaleDialogProps) {
  const { businessId } = useAuth();
  const [customers, setCustomers] = useState<ExternalOwner[]>([]);
  const [customerId, setCustomerId] = useState<string>(NEW_CUSTOMER);
  const [newCustomer, setNewCustomer] = useState({ name: '', email: '', phone: '', address: '', line1: '', line2: '', city: '', postcode: '', country: 'UK' });
  const [salePrice, setSalePrice] = useState<string>(bike?.asking_price ? String(bike.asking_price) : '');
  const [saleDate, setSaleDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [isExport, setIsExport] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  const [hasPartEx, setHasPartEx] = useState(false);
  const [incomingParts, setIncomingParts] = useState<IncomingExchangeItem[]>([]);
  const [partExEntries, setPartExEntries] = useState<PartExchangeEntry[]>([emptyPartExchange()]);
  const [activePartEx, setActivePartEx] = useState(0);
  const partEx = partExEntries[activePartEx] || partExEntries[0];
  const setPartEx = (update: PartExchangeEntry | ((current: PartExchangeEntry) => PartExchangeEntry)) =>
    setPartExEntries((entries) => entries.map((entry, index) => index === activePartEx ? (typeof update === 'function' ? update(entry) : update) : entry));
  const spokesFill = partEx.spokesFill;
  const setSpokesFill = (value: PartExchangeEntry['spokesFill']) => setPartEx((current) => ({ ...current, spokesFill: value }));
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [draftLoadFailed, setDraftLoadFailed] = useState(false);
  const [showPartExLookup, setShowPartExLookup] = useState(false);
  const [collectPartEx, setCollectPartEx] = useState(false);
  const [partExPickup, setPartExPickup] = useState({ street: '', city: '', postcode: '', country: 'UK', instructions: '' });

  const [fulfilment, setFulfilment] = useState<'collection' | 'delivery'>('collection');
  const [deliveryCharge, setDeliveryCharge] = useState('75');
  const [chargeDelivery, setChargeDelivery] = useState(true);
  const [bookCourier, setBookCourier] = useState(true);
  const [deferredJobs, setDeferredJobs] = useState<OpenJob[]>([]);
  const [overrideReason, setOverrideReason] = useState('');
  useEffect(() => {
    if (!isOpen || !bike?.id) return;
    openWorkshopJobs(bike.id).then((r) => setDeferredJobs(r.deferred)).catch(() => setDeferredJobs([]));
  }, [isOpen, bike?.id]);
  const [delivery, setDelivery] = useState({
    street: '',
    city: '',
    postcode: '',
    country: 'UK',
    instructions: '',
  });

  const { vatRegistered } = useVatRegistered();
  const isMargin = vatRegistered && bike?.finance_scheme === 'margin_scheme';
  // Exports zero-rate standard VAT sales only (margin sales carry no invoice VAT).
  const canExport = vatRegistered && !isMargin;
  const exportSale = canExport && isExport;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setDraftLoadFailed(false);
    setLoadingDraft(false);
    setIsExport(Boolean(bike?.is_export));
    setSalePrice(bike?.sale_price != null ? String(bike.sale_price) : bike?.asking_price != null ? String(bike.asking_price) : '');
    setCustomerId(initialCustomerId || NEW_CUSTOMER);
    setActivePartEx(0);
    setPartExEntries([emptyPartExchange()]);
    setHasPartEx(false);
    setIncomingParts([]);
    setNewCustomer({ name: '', email: '', phone: '', address: '', line1: '', line2: '', city: '', postcode: '', country: 'UK' });
    setSaleDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setOverrideReason('');
    setFulfilment('collection');
    setChargeDelivery(true);
    setBookCourier(true);
    setDelivery({ street: '', city: '', postcode: '', country: 'UK', instructions: '' });
    setShowPartExLookup(false);
    setCollectPartEx(false);
    setPartExPickup({ street: '', city: '', postcode: '', country: 'UK', instructions: '' });
    supabase
      .from('external_owners')
      .select('id, name, email, phone, address')
      .eq('is_demo', false)
      .order('name')
      .then(({ data }) => { if (active) setCustomers(data ?? []); });
    const deliveryDefault = Promise.resolve(supabase
      .from('app_settings')
      .select('value')
      .eq('key', `default_delivery_charge:${businessId}`)
      .maybeSingle())
      .then(({ data }) => {
        const raw = data?.value;
        const value = typeof raw === 'number' || typeof raw === 'string' ? Number(raw) : NaN;
        return Number.isFinite(value) && value >= 0 ? String(value) : '75';
      }).catch(() => '75');
    if (bike?.is_demo) {
      // Walkthrough practice sale: a demo customer swapping a second demo bike for a £500 allowance.
      setBookCourier(false);
      setNewCustomer((c) => ({ ...c, name: DEMO_SAMPLE.customerName }));
      setHasPartEx(true);
      setPartExEntries([{ ...emptyPartExchange(), ...DEMO_SAMPLE.partExchange }]);
    } else if (prefill) {
      deliveryDefault.then((value) => { if (active) setDeliveryCharge(value); });
      if (prefill.customerId) setCustomerId(prefill.customerId);
      setHasPartEx(true);
      setPartExEntries([{ ...emptyPartExchange(), bikeId: prefill.partExBikeId, make: prefill.make, model: prefill.model, value: String(prefill.value) }]);
      supabase.from('bikes').select('year, frame_number, size, colour, bike_type').eq('id', prefill.partExBikeId).maybeSingle()
        .then(({ data }) => {
          if (active && data) setPartExEntries((entries) => entries.map((entry, index) => index === 0 ? {
            ...entry,
            year: data.year == null ? '' : String(data.year),
            frame_number: data.frame_number ?? '',
            size: data.size ?? '',
            colour: data.colour ?? '',
            bike_type: data.bike_type ?? '',
          } : entry));
        });
    } else if (bike?.id) {
      setLoadingDraft(true);
      Promise.resolve(supabase
        .from('sale_drafts')
        .select('payload')
        .eq('bike_id', bike.id)
        .maybeSingle())
        .then(async ({ data, error }) => {
          if (!active) return;
          if (error) throw error;
          const d = data?.payload as any;
          const defaultCharge = await deliveryDefault;
          if (!active) return;
          setDeliveryCharge(d?.deliveryCharge ?? defaultCharge);
          if (!d) return;
          if (d.customerId) setCustomerId(d.customerId);
          if (d.newCustomer) setNewCustomer((c) => ({ ...c, ...d.newCustomer }));
          if (d.salePrice !== undefined) setSalePrice(d.salePrice);
          if (d.saleDate) setSaleDate(d.saleDate);
          if (d.notes !== undefined) setNotes(d.notes);
          if (d.isExport !== undefined) setIsExport(d.isExport);
          if (d.hasPartEx !== undefined) setHasPartEx(d.hasPartEx);
          if (Array.isArray(d.incomingParts)) setIncomingParts(d.incomingParts);
          setPartExEntries(restorePartExchangeEntries(d, emptyPartExchange));
          if (d.overrideReason) setOverrideReason(d.overrideReason);
          if (d.collectPartEx !== undefined) setCollectPartEx(d.collectPartEx);
          if (d.partExPickup) setPartExPickup(d.partExPickup);
          if (d.fulfilment) setFulfilment(d.fulfilment);
          if (d.deliveryCharge !== undefined) setDeliveryCharge(d.deliveryCharge);
          if (d.chargeDelivery !== undefined) setChargeDelivery(d.chargeDelivery);
          if (d.bookCourier !== undefined) setBookCourier(d.bookCourier);
          if (d.delivery) setDelivery(d.delivery);
        }).catch((error) => { if (active) { setDraftLoadFailed(true); toast.error(`Could not load the saved sale draft: ${error.message}. Close and reopen to retry; your draft has not been changed.`); } })
        .finally(() => { if (active) setLoadingDraft(false); });
    }
    return () => { active = false; };
  }, [isOpen, bike?.id, bike?.is_export, bike?.sale_price, bike?.asking_price, initialCustomerId]);

  const draftPayload = () => ({
    customerId,
    newCustomer,
    salePrice,
    saleDate,
    notes,
    isExport,
    hasPartEx,
    partExchanges: partExEntries,
    incomingParts,
    overrideReason,
    collectPartEx,
    partExPickup,
    fulfilment,
    deliveryCharge,
    chargeDelivery,
    bookCourier,
    delivery,
  });

  const handleSaveDraft = async () => {
    if (!bike?.id) return;
    setSavingDraft(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await supabase
        .from('sale_drafts')
        .upsert(
          { bike_id: bike.id, payload: draftPayload() as any, created_by: userData.user?.id ?? null },
          { onConflict: 'bike_id' },
        );
      if (error) throw error;
      toast.success('Sale saved as a draft — nothing has been invoiced yet');
      onSuccess();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSavingDraft(false);
    }
  };

  const totals = useMemo(() => {
    const gross = Number(salePrice) || 0;
    const pxValue = (hasPartEx ? partExchangeAllowanceTotal(partExEntries.map((entry) => entry.value)) : 0) + exchangeAllowance(incomingParts);
    const deliveryFee = fulfilment === 'delivery' && chargeDelivery ? Number(deliveryCharge) || 0 : 0;
    const balance = Math.max(0, gross + deliveryFee - pxValue);
    if (!vatRegistered || exportSale) {
      return {
        gross,
        pxValue,
        deliveryFee,
        balance,
        net: gross + deliveryFee,
        vatRate: 0,
        invoiceVat: 0,
        marginVat: 0,
      };
    }
    if (isMargin) {
      const purchase = Number(bike?.purchase_price || 0);
      const marginVat = Math.max(0, gross - purchase) * 20 / 120;
      // Delivery is standard rated even on a margin scheme bike.
      const deliveryVat = deliveryFee - deliveryFee / 1.2;
      return {
        gross,
        pxValue,
        deliveryFee,
        balance,
        net: gross + deliveryFee - deliveryVat,
        vatRate: 0,
        invoiceVat: deliveryVat,
        marginVat,
      };
    }
    const net = (gross + deliveryFee) / 1.2;
    return {
      gross,
      pxValue,
      deliveryFee,
      balance,
      net,
      vatRate: 20,
      invoiceVat: gross + deliveryFee - net,
      marginVat: 0,
    };
  }, [salePrice, isMargin, vatRegistered, exportSale, bike?.purchase_price, hasPartEx, partExEntries, incomingParts, fulfilment, chargeDelivery, deliveryCharge]);


  const copyBuyerAddress = () => {
    const chosen = customers.find((customer) => customer.id === customerId);
    const address = parseCustomerAddress(chosen ? chosen.address : addressLines(newCustomer), chosen ? 'UK' : newCustomer.country || 'UK');
    setDelivery((current) => ({ ...current, ...address }));
    if (!address.street || !address.city || !address.postcode) {
      toast.warning('The buyer address is incomplete — fill in the missing fields');
    } else {
      toast.success('Buyer address copied');
    }
  };

  const copyPartExBuyerAddress = () => {
    const chosen = customers.find((customer) => customer.id === customerId);
    const address = parseCustomerAddress(chosen ? chosen.address : addressLines(newCustomer), chosen ? 'UK' : newCustomer.country || 'UK');
    setPartExPickup((current) => ({ ...current, ...address }));
    if (!address.street || !address.city || !address.postcode) {
      toast.warning('The buyer address is incomplete — fill in the missing fields');
    } else {
      toast.success('Buyer address copied for part-exchange collection');
    }
  };

  // Selling a consigned bike: the buyer's allowance and what the consignor is credited can differ.
  const isConsigned = bike?.source === 'customer_consignment';
  const consignorSplit = useMemo(() => {
    const entries = [...(hasPartEx ? partExEntries : []), ...incomingParts];
    return isConsigned && entries.length ? consignorSaleSplit(totals.gross, totals.pxValue, consignorCreditTotal(entries)) : null;
  }, [isConsigned, hasPartEx, partExEntries, incomingParts, totals.gross, totals.pxValue]);
  const linkedPartExDelivery = hasPartEx && collectPartEx && fulfilment === 'delivery' && bookCourier;
  const standalonePartExCollection = hasPartEx && collectPartEx && !linkedPartExDelivery;

  const handleSubmit = async () => {
    const gross = Number(salePrice);
    if (!gross || gross <= 0) {
      toast.error('Enter a valid sale price');
      return;
    }
    if (customerId === NEW_CUSTOMER && !newCustomer.name.trim()) {
      toast.error('Enter the customer name');
      return;
    }
    if (hasPartEx) {
      if (partExEntries.some((entry) => !entry.make.trim() || !entry.model.trim())) {
        toast.error('Enter the make and model for every part-exchange bike');
        return;
      }
      const allowanceError = validatePartExchangeAllowances(partExEntries.map((entry) => entry.value), gross);
      if (allowanceError) { toast.error(allowanceError); return; }
      if (collectPartEx && partExEntries.some((entry) => !entry.bike_type)) {
        toast.error('Choose a bike type for every part-exchange collection');
        return;
      }
      if (standalonePartExCollection && (!partExPickup.street.trim() || !partExPickup.city.trim() || !partExPickup.postcode.trim())) {
        toast.error('Enter the part-exchange collection street, city and postcode');
        return;
      }
    }
    if (fulfilment === 'delivery' && bookCourier) {
      if (!delivery.street.trim() || !delivery.city.trim() || !delivery.postcode.trim()) {
        toast.error('Enter the delivery street, city and postcode');
        return;
      }
    }


    const incomingError = exchangeItemError(incomingParts, hasPartEx ? partExEntries.map((entry) => entry.value) : [], Number(salePrice));
    if (incomingError) return toast.error(incomingError);
    const creditError = isConsigned ? consignorCreditError([...(hasPartEx ? partExEntries : []), ...incomingParts]) : null;
    if (creditError) return toast.error(creditError);
    setSubmitting(true);
    try {
      // One server step: customer, part-ex bike, invoice number, invoice, bike
      // update, activity and draft clean-up all succeed together or not at all.
      // The bike stays for sale until a deposit or payment is marked.
      const issuedAt = new Date(`${saleDate}T12:00:00Z`).toISOString();
      const absorbedDelivery = fulfilment === 'delivery' && !chargeDelivery ? Number(deliveryCharge) || 0 : 0;
      const isNewCustomer = customerId === NEW_CUSTOMER;
      const { data: result, error: saleError } = await supabase.rpc('record_stock_sale' as any, {
        p: {
          kind: 'bike',
          bike_id: bike.id,
          customer_id: isNewCustomer ? null : customerId || null,
          new_customer: isNewCustomer ? {
            name: newCustomer.name.trim(),
            email: newCustomer.email.trim(),
            phone: newCustomer.phone.trim(),
            address: (addressLines({ ...newCustomer, postcode: newCustomer.postcode.toUpperCase() }) || newCustomer.address.trim()),
          } : null,
          issued_at: issuedAt,
          sale_gross: Number(totals.gross.toFixed(2)),
          balance: Number(totals.balance.toFixed(2)),
          net: Number(totals.net.toFixed(2)),
          vat_rate: totals.vatRate,
          is_export: exportSale,
          delivery_method: fulfilment === 'delivery' ? 'delivery' : 'collection',
          delivery_charge: fulfilment === 'delivery' ? Number((Number(deliveryCharge) || 0).toFixed(2)) : 0,
          delivery_charged_to_customer: fulfilment === 'delivery' && chargeDelivery,
          absorbed_delivery: absorbedDelivery,
          note: notes.trim(),
          part_exchange_value: hasPartEx ? Number(totals.pxValue.toFixed(2)) : null,
          part_exchange_parts: exchangePayload(incomingParts, isConsigned).parts,
          part_exchanges: hasPartEx ? partExEntries.map((entry) => ({
            bike_id: entry.bikeId,
            value: Number(Number(entry.value).toFixed(2)),
            ...consignorValuePayload(entry, isConsigned),
            bike: entry.bikeId ? null : {
              make: entry.make.trim(), model: entry.model.trim(), year: entry.year,
              frame_number: entry.frame_number.trim(), size: entry.size.trim(), colour: entry.colour.trim(),
              bike_type: entry.bike_type, finance_scheme: entry.finance_scheme, purchase_vat_treatment: entry.purchase_vat_treatment ?? (entry.finance_scheme === 'vat_qualifying' ? 'standard_20' : 'margin_scheme'),
              ...(entry.spokesFill ? partExchangeCatalogFields(entry.spokesFill.raw, entry.spokesFill.mapped, entry.spokesFill.size) : {}),
            },
          })) : [],
        },
      });
      if (saleError) throw saleError;
      const r = result as any;
      const invoice = { id: r.invoice_id as string, invoice_number: r.invoice_number as string };
      const partExBikeIds: string[] = r.part_exchange_bike_ids ?? (r.part_exchange_bike_id ? [r.part_exchange_bike_id] : []);
      const partExBikeId = partExBikeIds[0] ?? null;
      const externalCustomerId: string | null = r.customer_id ?? null;

      for (const [index, incomingBikeId] of partExBikeIds.entries()) {
        const entry = partExEntries[index];
        const attachment = entry?.spokesFill;
        if (!attachment || entry.bikeId) continue;
        try {
          await saveCatalogBike(attachment.raw, attachment.mapped);
          const link = await upsertComponentsForBike(incomingBikeId, attachment.mapped.components);
          if (link.failed.length) {
            toast.warning(`Part exchange saved, but some parts were not added: ${describeLinkResult(link)}`);
          } else {
            toast.success(`${link.linked} parts added to the part-exchange bike`);
          }
        } catch (error) {
          toast.warning(`Part exchange saved, but its components were not added: ${(error as Error).message}`);
        }
      }

      // The demo bike's practice sale stops here: no email, no accounting, no courier.
      if (bike.is_demo) {
        toast.success(`Practice sale recorded — invoice ${invoice.invoice_number}`);
        onSuccess();
        onClose();
        return;
      }

      // Listings stay live until a deposit or payment is marked on the invoice.


      toast.success(`Sale recorded — invoice ${invoice.invoice_number}`, {
        duration: 15000,
        action: { label: 'View invoice', onClick: () => window.open(invoicePath(invoice.id), '_blank') },
      });

      {
        const chosenCustomer = customers.find((c) => c.id === externalCustomerId);
        const customerEmail = (chosenCustomer?.email ?? newCustomer.email ?? '').trim();
        if (customerEmail) {
          const er = await emailInvoice(invoice.id);
          if (er.ok) toast.success(`Invoice emailed to ${er.to}`);
          else toast.warning(`Sale saved, but the invoice email failed: ${er.error}`);
        } else {
          toast.info('No customer email — open the invoice to email or print it');
        }
      }

      try {
        await syncInvoice(invoice.id);
        toast.success('Invoice synced to QuickBooks');
      } catch (e) {
        toast.warning(`Saved, but QuickBooks sync failed: ${(e as Error).message}`);
      }

      // Xero posts independently; a failure never blocks the sale or QuickBooks.
      {
        const xr = await trySyncXeroInvoice(invoice.id);
        if (!xr.ok) toast.warning(`Saved, but Xero sync failed: ${xr.error}`);
        else if (!xr.skipped) toast.success('Invoice synced to Xero');
      }
      for (const note of await syncExchangePurchases(invoice.id)) toast.warning(note);

      if (fulfilment === 'delivery' && bookCourier) {
        const chosen = customers.find((c) => c.id === externalCustomerId);
        const { data: booking, error: bookingError } = await supabase.functions.invoke('create-delivery-order', {
          body: {
            bike_id: bike.id,
            receiver_name: chosen?.name ?? newCustomer.name.trim(),
            receiver_email: chosen?.email ?? newCustomer.email.trim(),
            receiver_phone: chosen?.phone ?? newCustomer.phone.trim(),
            receiver_street: delivery.street.trim(),
            receiver_city: delivery.city.trim(),
            receiver_postcode: delivery.postcode.trim(),
            receiver_country: delivery.country.trim() || 'UK',
            delivery_instructions: delivery.instructions.trim(),
            override_reason: overrideReason.trim() || undefined,
            ...(linkedPartExDelivery ? {
              part_exchange_bike_id: partExBikeId,
              part_exchange_type: partExEntries[0].bike_type,
            } : {}),
          },
        });
        const failure = await bookingFailure(booking, bookingError);
        if (failure) {
          toast.warning(`Sale saved, but delivery was not booked: ${failure.message} Retry from the invoice's Logistics section — do not record the sale again.`, { duration: 15000 });
        } else {
          toast.success(linkedPartExDelivery
            ? 'Delivery and part-exchange collection booked with Cycle Courier Co'
            : 'Delivery booked with Cycle Courier Co');
          if ((booking as any)?.part_exchange_error) {
            toast.warning((booking as any).part_exchange_error);
          }
        }
      }

      const standaloneIds = standalonePartExchangeIds(partExBikeIds, collectPartEx, linkedPartExDelivery);
      for (const incomingBikeId of standaloneIds) {
        const incomingEntry = partExEntries[partExBikeIds.indexOf(incomingBikeId)];
        const pickup = linkedPartExDelivery ? delivery : partExPickup;
        const chosen = customers.find((c) => c.id === externalCustomerId);
        const { data: collection, error: collectionError } = await supabase.functions.invoke('create-collection-order', {
          body: {
            bike_id: incomingBikeId,
            sender_name: chosen?.name ?? newCustomer.name.trim(),
            sender_email: chosen?.email ?? newCustomer.email.trim(),
            sender_phone: chosen?.phone ?? newCustomer.phone.trim(),
            address_street: pickup.street.trim(),
            address_city: pickup.city.trim(),
            address_postcode: pickup.postcode.trim(),
            address_country: pickup.country.trim() || 'UK',
            delivery_instructions: pickup.instructions.trim(),
            bike_type: incomingEntry.bike_type,
          },
        });
        const failure = await bookingFailure(collection, collectionError);
        if (failure) {
          toast.warning(`Sale saved, but the part-exchange collection failed: ${failure.message}`, { duration: 15000 });
        } else {
          toast.success('Part-exchange collection booked with Cycle Courier Co');
        }
      }

      onSuccess();
      onClose();

    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record sale</DialogTitle>
          <DialogDescription>
            Capture the sale details and raise the invoice for {bike?.make} {bike?.model}.
            {bike?.is_demo && ' This is a practice sale on the demo bike: nothing is emailed, synced or booked.'}
          </DialogDescription>
        </DialogHeader>

        {loadingDraft && <p role="status" className="text-sm text-muted-foreground">Loading saved sale details…</p>}
        <fieldset disabled={loadingDraft || submitting || savingDraft || draftLoadFailed} className="space-y-4 min-w-0">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sale-price">{vatRegistered ? 'Sale price (inc. VAT)' : 'Sale price'}</Label>
              <Input
                id="sale-price"
                type="number"
                step="0.01"
                min="0"
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sale-date">Sale date</Label>
              <Input id="sale-date" type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sale-customer">Customer</Label>
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger id="sale-customer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-[280px] overflow-y-auto">
                <SelectItem value={NEW_CUSTOMER}>+ New customer</SelectItem>
                {customers.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {customerId === NEW_CUSTOMER && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cust-name">Name</Label>
                <Input id="cust-name" value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-email">Email</Label>
                <Input id="cust-email" type="email" value={newCustomer.email} onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-phone">Phone</Label>
                <Input id="cust-phone" value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cust-line1">Address line 1</Label>
                <Input id="cust-line1" value={newCustomer.line1} onChange={(e) => setNewCustomer({ ...newCustomer, line1: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cust-line2">Address line 2 (optional)</Label>
                <Input id="cust-line2" value={newCustomer.line2} onChange={(e) => setNewCustomer({ ...newCustomer, line2: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-city">Town / city</Label>
                <Input id="cust-city" value={newCustomer.city} onChange={(e) => setNewCustomer({ ...newCustomer, city: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-postcode">Postcode</Label>
                <Input id="cust-postcode" value={newCustomer.postcode} onChange={(e) => setNewCustomer({ ...newCustomer, postcode: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="cust-country">Country</Label>
                <Input id="cust-country" value={newCustomer.country} onChange={(e) => setNewCustomer({ ...newCustomer, country: e.target.value })} />
              </div>
            </div>
          )}

          <Separator />

          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor="part-ex-toggle">Part exchange</Label>
              <p className="text-xs text-muted-foreground">Take one or more bikes in against this sale; add incoming parts below</p>
            </div>
            <Switch id="part-ex-toggle" checked={hasPartEx} onCheckedChange={setHasPartEx} disabled={!!prefill} />
          </div>

          {hasPartEx && (
            <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <p className="text-sm font-medium">{partExEntries.length} incoming bike{partExEntries.length === 1 ? '' : 's'} · total allowance £{totals.pxValue.toFixed(2)}</p>
                <div className="flex flex-wrap gap-2">
                  {partExEntries.map((entry, index) => <Button type="button" key={index} size="sm" variant={activePartEx === index ? 'default' : 'outline'} onClick={() => { setActivePartEx(index); setShowPartExLookup(false); }} aria-pressed={activePartEx === index}>Part exchange bike {index + 1}</Button>)}
                  <Button type="button" size="sm" variant="secondary" onClick={() => { setPartExEntries((entries) => [...entries, emptyPartExchange()]); setActivePartEx(partExEntries.length); setShowPartExLookup(false); }}>Add another part-exchange bike</Button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm">Editing bike {activePartEx + 1}{partEx.make ? ` · ${partEx.make} ${partEx.model}` : ''}</p>
                  {partExEntries.length > 1 && !partEx.bikeId && <Button type="button" size="sm" variant="ghost" onClick={() => { setPartExEntries((entries) => entries.filter((_, index) => index !== activePartEx)); setActivePartEx(0); setShowPartExLookup(false); }}>Remove this bike</Button>}
                </div>
              </div>
              {!partEx.bikeId && (
                <div className="space-y-3 sm:col-span-2">
                  {!spokesFill && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setShowPartExLookup((visible) => !visible)}>
                      {showPartExLookup ? 'Hide 99spokes search' : 'Search 99spokes & autofill'}
                    </Button>
                  )}
                  {showPartExLookup && !spokesFill && (
                    <SpokesLookup
                      confirmLabel="Fill part-exchange details"
                      onSelect={(payload) => {
                        setPartEx((current) => ({
                          ...current,
                          ...partExchangeAutofill(payload.mapped.bikeFields, payload.size),
                        }));
                        setSpokesFill(payload);
                        setShowPartExLookup(false);
                        toast.success(`Details filled — ${payload.mapped.components.length} components will be added when the sale is saved`);
                      }}
                    />
                  )}
                  {spokesFill && (
                    <div className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground sm:col-span-2">
                      <span>Full 99spokes details attached — {spokesFill.mapped.components.length} components will be linked on save.</span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setSpokesFill(null)}>Remove full details</Button>
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="px-make">Make</Label>
                <Input id="px-make" value={partEx.make} onChange={(e) => setPartEx({ ...partEx, make: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="px-model">Model</Label>
                <Input id="px-model" value={partEx.model} onChange={(e) => setPartEx({ ...partEx, model: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="px-year">Year (optional)</Label>
                <Input id="px-year" type="number" min="1800" max="2200" value={partEx.year} onChange={(e) => setPartEx({ ...partEx, year: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="px-frame">Frame number (optional)</Label>
                <Input id="px-frame" value={partEx.frame_number} onChange={(e) => setPartEx({ ...partEx, frame_number: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="px-size">Size (optional)</Label>
                <Input id="px-size" value={partEx.size} onChange={(e) => setPartEx({ ...partEx, size: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="px-colour">Colour (optional)</Label>
                <Input id="px-colour" value={partEx.colour} onChange={(e) => setPartEx({ ...partEx, colour: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="px-type">Bike type {collectPartEx ? '' : '(optional)'}</Label>
                <Select value={partEx.bike_type} onValueChange={(value) => setPartEx({ ...partEx, bike_type: value })}>
                  <SelectTrigger id="px-type"><SelectValue placeholder="Choose a bike type" /></SelectTrigger>
                  <SelectContent>
                    {BIKE_TYPES.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="px-value">Part exchange allowance</Label>
                <Input
                  id="px-value"
                  type="number"
                  step="0.01"
                  min="0"
                  value={partEx.value}
                  onChange={(e) => setPartEx({ ...partEx, value: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              {isConsigned && (
                <div className="space-y-1.5">
                  <Label htmlFor="px-consignor-value">Credited to consignor</Label>
                  <Input
                    id="px-consignor-value"
                    type="number"
                    step="0.01"
                    min="0"
                    value={partEx.consignorValue ?? ''}
                    onChange={(e) => setPartEx({ ...partEx, consignorValue: e.target.value })}
                    placeholder={partEx.value ? `Same as allowance (${partEx.value})` : 'Same as allowance'}
                    aria-describedby="px-consignor-help"
                  />
                  <p id="px-consignor-help" className="text-xs text-muted-foreground">What the consignor accepts for this bike. Leave blank if it matches the allowance.</p>
                </div>
              )}
              <div className="space-y-1.5 sm:col-span-2">
                <PurchaseVatFields value={partEx.purchase_vat_treatment ?? (partEx.finance_scheme === 'vat_qualifying' ? 'standard_20' : 'margin_scheme')} gross={isConsigned ? consignorCredit(partEx) : Number(partEx.value) || 0} label="Purchase VAT for incoming bike" onChange={value => setPartEx({ ...partEx, purchase_vat_treatment: value, finance_scheme: value === 'margin_scheme' ? 'margin_scheme' : 'vat_qualifying' })} />
                <p className="text-xs text-muted-foreground">
                  {isConsigned
                    ? 'Each incoming bike is created at intake status. Its purchase price is the amount credited to the consignor; the allowance is what the buyer sees on the invoice.'
                    : 'Each incoming bike is created at intake status with its own allowance as its purchase price.'}
                </p>
              </div>


            </div>
          )}

          <Separator />

          <IncomingExchangeItems items={incomingParts} onChange={setIncomingParts} allowBikes={false} consignorAmounts={isConsigned} disabled={submitting || loadingDraft || draftLoadFailed} />

          <div className="space-y-3" role="group" aria-label="Delivery and collection">
            <div>
              <Label htmlFor="sale-fulfilment">Fulfilment</Label>
              <p className="text-xs text-muted-foreground">How the customer gets the bike</p>
            </div>
            <Select value={fulfilment} onValueChange={(v) => setFulfilment(v as 'collection' | 'delivery')}>
              <SelectTrigger id="sale-fulfilment">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="collection">Ready for collection</SelectItem>
                <SelectItem value="delivery">Book a delivery</SelectItem>
              </SelectContent>
            </Select>

            {fulfilment === 'delivery' && (
              <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="delivery-charge">Delivery charge</Label>
                  <Input
                    id="delivery-charge"
                    type="number"
                    step="0.01"
                    min="0"
                    value={deliveryCharge}
                    onChange={(e) => setDeliveryCharge(e.target.value)}
                  />
                </div>
                <div className="flex items-center justify-between gap-3 sm:pt-6">
                  <div>
                    <Label htmlFor="charge-delivery">Charge the customer</Label>
                    <p className="text-xs text-muted-foreground">
                      {chargeDelivery ? 'Added to the invoice' : 'Absorbed as a cost on the bike'}
                    </p>
                  </div>
                  <Switch id="charge-delivery" checked={chargeDelivery} onCheckedChange={setChargeDelivery} />
                </div>

                <div className="flex items-center justify-between gap-3 sm:col-span-2">
                  <div>
                    <Label htmlFor="book-courier">Book with Cycle Courier Co</Label>
                    <p className="text-xs text-muted-foreground">Creates the outbound courier order now</p>
                  </div>
                  <Switch id="book-courier" checked={bookCourier} onCheckedChange={setBookCourier} />
                </div>

                {bookCourier && deferredJobs.length > 0 && (
                  <div className="space-y-2 rounded-md border border-border p-3 text-sm sm:col-span-2">
                    <p className="font-medium text-destructive">{deferredJobs.length} deferred job{deferredJobs.length === 1 ? '' : 's'} not done yet</p>
                    <ul className="list-disc pl-5 text-muted-foreground">{deferredJobs.map((j) => <li key={j.id}>{j.title}</li>)}</ul>
                    <p className="text-xs text-muted-foreground">The courier won't be booked until these are done. An owner/admin can book anyway by giving a reason.</p>
                    <Textarea placeholder="Reason to book delivery anyway (optional, owner/admin)" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} />
                  </div>
                )}
                {bookCourier && (
                  <>
                    <div className="sm:col-span-2">
                      <Button type="button" variant="outline" size="sm" onClick={copyBuyerAddress}>Copy buyer address</Button>
                      <p className="mt-1 text-xs text-muted-foreground">Uses the selected buyer's saved address, or the new buyer fields above.</p>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="del-street">Delivery street</Label>
                      <Input id="del-street" value={delivery.street} onChange={(e) => setDelivery({ ...delivery, street: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="del-city">City</Label>
                      <Input id="del-city" value={delivery.city} onChange={(e) => setDelivery({ ...delivery, city: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="del-postcode">Postcode</Label>
                      <Input id="del-postcode" value={delivery.postcode} onChange={(e) => setDelivery({ ...delivery, postcode: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="del-country">Country</Label>
                      <Input id="del-country" value={delivery.country} onChange={(e) => setDelivery({ ...delivery, country: e.target.value })} />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="del-instructions">Delivery instructions (optional)</Label>
                      <Textarea
                        id="del-instructions"
                        rows={2}
                        value={delivery.instructions}
                        onChange={(e) => setDelivery({ ...delivery, instructions: e.target.value })}
                      />
                    </div>
                  </>
                )}
              </div>
            )}
            {hasPartEx && (
              <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 border-t pt-3 sm:col-span-2">
                <div>
                  <Label htmlFor="collect-part-ex">Book part-exchange collection</Label>
                  <p className="text-xs text-muted-foreground">
                    {linkedPartExDelivery
                      ? 'A linked Cycle Courier return brings this bike back from the buyer'
                      : 'Cycle Courier collects the incoming bike from the seller'}
                  </p>
                </div>
                <Switch id="collect-part-ex" checked={collectPartEx} onCheckedChange={setCollectPartEx} />
              </div>

              {collectPartEx && linkedPartExDelivery && (
                <p className="rounded-md bg-muted/50 p-3 text-xs text-muted-foreground sm:col-span-2">
                  The first incoming bike uses a linked return with the delivery (bike swap). Any additional bikes are booked as separate collections from the same buyer address, each with its own tracking.
                </p>
              )}

              {collectPartEx && standalonePartExCollection && (
                <>
                  <div className="sm:col-span-2">
                    <Button type="button" variant="outline" size="sm" onClick={copyPartExBuyerAddress}>Copy buyer address</Button>
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="px-pickup-street">Collection street</Label>
                    <Input id="px-pickup-street" value={partExPickup.street} onChange={(e) => setPartExPickup({ ...partExPickup, street: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="px-pickup-city">City</Label>
                    <Input id="px-pickup-city" value={partExPickup.city} onChange={(e) => setPartExPickup({ ...partExPickup, city: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="px-pickup-postcode">Postcode</Label>
                    <Input id="px-pickup-postcode" value={partExPickup.postcode} onChange={(e) => setPartExPickup({ ...partExPickup, postcode: e.target.value })} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="px-pickup-country">Country</Label>
                    <Input id="px-pickup-country" value={partExPickup.country} onChange={(e) => setPartExPickup({ ...partExPickup, country: e.target.value })} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="px-pickup-instructions">Collection instructions (optional)</Label>
                    <Textarea id="px-pickup-instructions" rows={2} value={partExPickup.instructions} onChange={(e) => setPartExPickup({ ...partExPickup, instructions: e.target.value })} />
                  </div>
                </>
              )}
              </div>
            )}
          </div>


          <div className="space-y-1.5">
            <Label htmlFor="sale-notes">Notes (optional)</Label>
            <Textarea id="sale-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>

          <Separator />

          {canExport && (
            <div className="flex items-start justify-between gap-3 rounded-md border p-3">
              <div>
                <Label htmlFor="sale-export">Going for export</Label>
                <p className="text-xs text-muted-foreground">Invoice with no VAT (zero-rated). Keep proof of export for HMRC.</p>
              </div>
              <Switch id="sale-export" checked={isExport} onCheckedChange={setIsExport} />
            </div>
          )}

          <div className="space-y-1 rounded-md bg-muted/50 p-3 text-sm">
            {vatRegistered && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Scheme</span>
                <span>{isMargin ? 'Margin scheme' : exportSale ? 'Export (zero-rated)' : 'Standard VAT'}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Bike sale price</span>
              <span>£{totals.gross.toFixed(2)}</span>
            </div>
            {vatRegistered && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice VAT ({totals.vatRate}%)</span>
                <span>£{totals.invoiceVat.toFixed(2)}</span>
              </div>
            )}
            {(hasPartEx || incomingParts.length > 0) && (
              <div className="flex justify-between" data-tour={bike?.is_demo ? 'px-allowance' : undefined}>
                <span className="text-muted-foreground">Part exchange allowance</span>
                <span>−£{totals.pxValue.toFixed(2)}</span>
              </div>
            )}
            {fulfilment === 'delivery' && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Delivery {chargeDelivery ? '(charged)' : '(absorbed as a cost)'}
                </span>
                <span>{chargeDelivery ? `£${totals.deliveryFee.toFixed(2)}` : `−£${(Number(deliveryCharge) || 0).toFixed(2)} cost`}</span>
              </div>
            )}
            <div className="flex justify-between font-medium">
              <span>{hasPartEx || incomingParts.length > 0 ? 'Balance due' : 'Invoice total'}</span>
              <span>£{totals.balance.toFixed(2)}</span>
            </div>

            {consignorSplit && (
              <div className="mt-2 space-y-1 border-t pt-2" role="group" aria-label="Consignor settlement">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Part exchange credited to consignor</span>
                  <span>£{consignorSplit.credit.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Sale value for consignor payout</span>
                  <span>£{consignorSplit.proceeds.toFixed(2)}</span>
                </div>
                {consignorSplit.dealerFunded !== 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{consignorSplit.dealerFunded > 0 ? 'Allowance funded by you' : 'Kept by you above the allowance'}</span>
                    <span>£{Math.abs(consignorSplit.dealerFunded).toFixed(2)}</span>
                  </div>
                )}
              </div>
            )}

            {isMargin && (
              <div className="flex justify-between pt-1 text-muted-foreground">
                <span>Margin VAT on the full sale price</span>
                <span>£{totals.marginVat.toFixed(2)}</span>
              </div>
            )}
          </div>
        </fieldset>

        <DialogFooter className="flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={onClose} disabled={submitting || savingDraft}>Cancel</Button>
          <Button variant="secondary" onClick={handleSaveDraft} disabled={submitting || savingDraft || loadingDraft || draftLoadFailed}>
            {savingDraft && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save as draft
          </Button>
          <Button onClick={handleSubmit} disabled={submitting || savingDraft || loadingDraft || draftLoadFailed} data-tour={bike?.is_demo ? 'record-sale-submit' : undefined}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Record sale
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
