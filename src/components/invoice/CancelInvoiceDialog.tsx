import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { functionErrorMessage } from '@/services/inspectabike';
import { canCancelInvoice } from '../../../supabase/functions/_shared/invoice-cancellation';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogCancel } from '@/components/ui/alert-dialog';

type Invoice = { id: string; invoice_number: string; status: string; type: string; paid_at?: string | null; deposit_received_at?: string | null; deposit_amount?: number | null; cancellation_requested_at?: string | null };
export default function CancelInvoiceDialog({ invoice, onCancelled }: { invoice: Invoice; onCancelled: () => void }) {
  const { hasRole } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmDeposit, setConfirmDeposit] = useState(false);
  const deposit = !!invoice.deposit_received_at || Number(invoice.deposit_amount) > 0;
  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('cancel-invoice', { body: { invoice_id: invoice.id, confirm_deposit: confirmDeposit } });
      if (error) throw new Error(await functionErrorMessage(error));
      if (!data?.ok) throw new Error('Cancellation could not be confirmed. Refresh the invoice and retry.');
    },
    onError: () => { onCancelled(); },
    onSuccess: () => { setOpen(false); toast.success('Invoice cancelled. Its record and deposit history have been kept.'); onCancelled(); },
  });
  if (!(hasRole('owner') || hasRole('admin')) || !canCancelInvoice(invoice)) return null;
  return <>
    <Button size="sm" variant="outline" onClick={() => { setConfirmDeposit(false); mutation.reset(); setOpen(true); }} aria-label={`Cancel invoice ${invoice.invoice_number}`}>
      <XCircle className="mr-1 h-4 w-4" />{invoice.cancellation_requested_at ? 'Retry cancellation' : 'Cancel invoice'}
    </Button>
    <AlertDialog open={open} onOpenChange={(value) => { if (!mutation.isPending) setOpen(value); }}>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel invoice {invoice.invoice_number}?</AlertDialogTitle>
          <AlertDialogDescription asChild><div className="space-y-2">
            <p>Cancel this invoice because the customer did not pay in full. The cancelled invoice stays in your records; its customer link stops working.</p>
            {invoice.type === 'sale' && <p>The bike returns to Awaiting listing with its sale price cleared. It is not automatically listed online.</p>}
            {invoice.type === 'part_sale' && <p>The sold part returns to stock.</p>}
            <p>Any unused part-exchange items are returned and their stock entries removed. Worked-on, listed or sold incoming items block cancellation. Cancel any booked Cycle Courier order first.</p>
            <p>QuickBooks and Xero invoices and related stock postings are cancelled where connected. If this fails, retry cancellation; no new payment can be recorded while it is pending.</p>
            {deposit && <p>A deposit{invoice.deposit_amount ? ` of £${Number(invoice.deposit_amount).toFixed(2)}` : ''} is recorded. Cancellation does not refund it. Handle its refund or retention separately, including any payments in your accounting system.</p>}
          </div></AlertDialogDescription>
        </AlertDialogHeader>
        {deposit && <label className="flex items-start gap-2 text-sm"><Checkbox checked={confirmDeposit} onCheckedChange={v => setConfirmDeposit(v === true)} disabled={mutation.isPending} />I will handle the recorded deposit separately</label>}
        {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error.message}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>Keep invoice</AlertDialogCancel>
          <Button variant="destructive" onClick={() => mutation.mutate()} disabled={mutation.isPending || (deposit && !confirmDeposit)}>
            {mutation.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{mutation.isPending ? 'Cancelling…' : 'Confirm cancellation'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
