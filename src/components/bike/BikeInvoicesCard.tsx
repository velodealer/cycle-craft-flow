import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Receipt } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { isSaleSecured } from '@/lib/saleDelisting';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type BikeInvoice = {
  id: string;
  invoice_number: string;
  status: string;
  gross: number;
  issued_at: string | null;
  created_at: string;
  paid_at: string | null;
  deposit_received_at: string | null;
  external_owners: { name: string } | null;
};

const gbp = (value: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(Number(value) || 0);

/** Invoices linked to this bike, with a direct route to payment or raising the first invoice. */
export default function BikeInvoicesCard({ bikeId, canRaise, onRaise, refreshKey }: {
  bikeId: string;
  canRaise: boolean;
  onRaise: () => void;
  refreshKey?: string;
}) {
  const [invoices, setInvoices] = useState<BikeInvoice[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    supabase.from('invoices')
      .select('id, invoice_number, status, gross, issued_at, created_at, paid_at, deposit_received_at, external_owners:external_customer_id(name)')
      .eq('bike_id', bikeId)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (active) setInvoices((data ?? []) as unknown as BikeInvoice[]);
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [bikeId, refreshKey]);

  const activeInvoice = invoices.find((invoice) => invoice.status !== 'cancelled');

  return (
    <Card id="invoices">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-base"><Receipt className="h-5 w-5" />Invoices</CardTitle>
        {canRaise && !activeInvoice && (
          <Button size="sm" onClick={onRaise}>Raise invoice</Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading invoices…</p>
        ) : invoices.length === 0 ? (
          <p className="text-sm text-muted-foreground">No invoice yet. Raise one here, even while this custom build is still in the workshop.</p>
        ) : invoices.map((invoice) => (
          <div key={invoice.id} className="rounded-md border p-3 text-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link to={`/invoices/${invoice.id}`} className="font-medium text-primary hover:underline">{invoice.invoice_number}</Link>
              <Badge variant={isSaleSecured(invoice) ? 'success' : invoice.status === 'cancelled' ? 'secondary' : 'outline'}>
                {invoice.paid_at || invoice.status === 'paid' ? 'Paid' : invoice.deposit_received_at ? 'Deposit received' : invoice.status}
              </Badge>
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-muted-foreground">
              <span>{invoice.external_owners?.name || 'No customer linked'}</span>
              <span>{gbp(invoice.gross)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{new Date(invoice.issued_at || invoice.created_at).toLocaleDateString('en-GB')}</span>
              <Button size="sm" variant="outline" asChild>
                <Link to={`/invoices/${invoice.id}`}>{isSaleSecured(invoice) ? 'View invoice' : 'Open / record payment'}</Link>
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
