import { useCallback, useEffect, useState } from 'react';
import CancelInvoiceDialog from '@/components/invoice/CancelInvoiceDialog';
import DemoBadge from '@/components/DemoBadge';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, Download, ExternalLink, Loader2, Mail, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { emailInvoice } from '@/lib/invoiceEmail';
import { syncInvoice } from '@/lib/quickbooks';
import { downloadGeneratedInvoicePdf } from '@/lib/invoicePdf';
import { fetchInvoiceView, publicInvoiceUrl } from '@/lib/invoiceView';
import { isSaleSecured, markInvoicePayment } from '@/lib/saleDelisting';
import { InvoiceDocument, type MirroredInvoice } from '@/components/invoice/InvoiceDocument';
import { toast } from 'sonner';

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const [inv, setInv] = useState<any>(null);
  const [doc, setDoc] = useState<MirroredInvoice | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState<'send' | 'sync' | 'pdf' | 'pay' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setDocError(null);
    const { data } = await supabase
      .from('invoices')
      .select('id, is_demo, invoice_number, quickbooks_invoice_id, bike_id, type, status, cancellation_requested_at, paid_at, deposit_received_at, deposit_amount, external_owners:external_customer_id(name, email)')
      .eq('id', id!)
      .maybeSingle();
    setInv(data);
    setTo((data as any)?.external_owners?.email ?? '');
    setDoc(null);
    if (data && data.status !== 'cancelled' && !data.cancellation_requested_at) {
      try { setDoc(await fetchInvoiceView({ invoice_id: id! })); }
      catch (e) { setDocError((e as Error).message); }
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const send = async () => {
    if (!to.includes('@')) return toast.error('Enter the customer email address');
    setBusy('send');
    const r = await emailInvoice(inv.id, to.trim());
    setBusy(null);
    if (r.ok) toast.success(`Invoice emailed to ${r.to}`);
    else toast.error(`Could not email the invoice: ${r.error}`);
  };

  const resync = async (fresh = false) => {
    setBusy('sync');
    try { await syncInvoice(inv.id, fresh); toast.success('Invoice synced to QuickBooks'); await load(); }
    catch (e) { toast.error(`QuickBooks sync failed: ${(e as Error).message}`); }
    finally { setBusy(null); }
  };

  const pdf = async () => {
    if (!doc) return;
    setBusy('pdf');
    try { await downloadGeneratedInvoicePdf(doc); }
    catch (e) { toast.error(`Could not create the PDF: ${(e as Error).message}`); }
    finally { setBusy(null); }
  };

  const markPayment = async (kind: 'deposit' | 'paid') => {
    let amount: number | undefined;
    if (kind === 'deposit') {
      const raw = window.prompt('Deposit amount received (£) — optional');
      if (raw === null) return;
      amount = raw.trim() ? Number(raw) : undefined;
      if (amount !== undefined && !(amount > 0)) return toast.error('Enter a valid amount');
    }
    setBusy('pay');
    try {
      await markInvoicePayment(inv, kind, amount);
      toast.success(kind === 'deposit' ? 'Deposit recorded — bike taken off sale' : 'Marked paid — bike taken off sale');
      await load();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(null); }
  };

  const copyLink = async () => {
    if (!doc?.public_token) return;
    await navigator.clipboard.writeText(publicInvoiceUrl(doc.public_token));
    toast.success('Customer link copied');
  };

  if (loading && !inv) return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  if (!inv) return <div className="p-6">Invoice not found. <Link to="/invoices" className="underline">Back to invoices</Link></div>;

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" asChild><Link to="/invoices"><ArrowLeft className="mr-1 h-4 w-4" />Invoices</Link></Button>
        <h1 className="text-lg font-semibold">Invoice {doc?.doc_number || inv.invoice_number} <DemoBadge show={(inv as any).is_demo === true} /></h1>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh from QuickBooks
        </Button>
      </div>

      {inv.status !== 'cancelled' && !inv.cancellation_requested_at && inv.type === 'sale' && inv.bike_id && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
          {isSaleSecured(inv) ? (
            <span className="text-muted-foreground">
              {inv.paid_at || inv.status === 'paid'
                ? 'Paid — bike is off sale.'
                : `Deposit received${inv.deposit_amount ? ` (£${Number(inv.deposit_amount).toFixed(2)})` : ''} — bike is off sale.`}
            </span>
          ) : (
            <span className="text-muted-foreground">Still listed for sale until a deposit or payment is received.</span>
          )}
          <div className="ml-auto flex gap-2">
            {!isSaleSecured(inv) && (
              <Button size="sm" variant="outline" onClick={() => markPayment('deposit')} disabled={busy !== null}>Deposit received</Button>
            )}
            {!(inv.paid_at || inv.status === 'paid') && (
              <Button size="sm" onClick={() => markPayment('paid')} disabled={busy !== null}>
                {busy === 'pay' && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Payment received
              </Button>
            )}
          </div>
        </div>
      )}


      <CancelInvoiceDialog invoice={inv} onCancelled={load} />
      {inv.status === 'cancelled' && <div className="rounded-md border p-4"><h2 className="font-semibold">Cancelled</h2><p className="text-sm text-muted-foreground">This invoice is kept for your records. Its customer link is no longer available.{inv.deposit_received_at ? ' The recorded deposit has not been automatically refunded.' : ''}</p></div>}
      {inv.status !== 'cancelled' && inv.cancellation_requested_at && <p role="status" className="rounded-md border p-4 text-sm">Cancellation is in progress. Retry cancellation to finish; payments, emails and sync are blocked.</p>}
      {doc && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={copyLink}><Copy className="mr-1 h-4 w-4" />Copy customer link</Button>
          {doc.public_token && <Button size="sm" variant="outline" asChild><a href={publicInvoiceUrl(doc.public_token)} target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-4 w-4" />Customer view</a></Button>}
          <Button size="sm" variant="outline" onClick={pdf}><Download className="mr-1 h-4 w-4" />PDF</Button>
          {doc.app_url && <Button size="sm" variant="ghost" asChild><a href={doc.app_url} target="_blank" rel="noreferrer">Open in QuickBooks</a></Button>}
          <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            <Input className="h-9 flex-1 sm:w-56" type="email" placeholder="customer@email.com" value={to} onChange={(e) => setTo(e.target.value)} />
            <Button size="sm" onClick={send} disabled={busy !== null}>
              {busy === 'send' ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Mail className="mr-1 h-4 w-4" />}Email
            </Button>
          </div>
        </div>
      )}

      {inv.status !== 'cancelled' && !inv.cancellation_requested_at && (loading && !doc ? (
        <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : docError ? (
        <div className="space-y-3 rounded-md border p-4 text-sm">
          <p>{docError}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => resync(false)} disabled={busy !== null}>
              {busy === 'sync' ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />}
              {inv.quickbooks_invoice_id ? 'Re-send to QuickBooks' : 'Send to QuickBooks'}
            </Button>
            {inv.quickbooks_invoice_id && (
              <Button size="sm" variant="outline" onClick={() => resync(true)} disabled={busy !== null}>
                Create fresh copy in QuickBooks
              </Button>
            )}
          </div>
        </div>
      ) : doc ? <InvoiceDocument inv={doc} /> : null)}
    </div>
  );
}
