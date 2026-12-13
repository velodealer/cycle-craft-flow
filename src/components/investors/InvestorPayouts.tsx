import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { type InvestorPayout, payoutTotal } from '@/lib/investorPayouts';
import { gbp } from '@/lib/gbp';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/hooks/use-toast';

export default function InvestorPayouts({ investorId, payouts, remainingBalance, canRecord = false }: {
  investorId: string; payouts: InvestorPayout[]; remainingBalance: number | null; canRecord?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [note, setNote] = useState('');
  const [requestId, setRequestId] = useState('');
  const [page, setPage] = useState(0);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('record_investor_payout', { _id: requestId, _investor_id: investorId, _amount: Number(amount), _paid_on: paidOn, _note: note.trim() });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['investor-reports'] }),
        queryClient.invalidateQueries({ queryKey: ['investor-payouts'] }),
      ]);
      setOpen(false);
      toast({ title: 'Payout recorded', description: 'The investor’s available balance has been updated.' });
    },
  });
  const valid = /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0 && Boolean(paidOn);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(payouts.length / 25) - 1));
  const newBalance = remainingBalance == null ? null : remainingBalance - Number(amount || 0);
  return <>
    <Card>
      <CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="text-base">Payouts</CardTitle>{canRecord && <Button variant="outline" onClick={() => { setAmount(''); setNote(''); setPaidOn(format(new Date(), 'yyyy-MM-dd')); setRequestId(crypto.randomUUID()); mutation.reset(); setOpen(true); }}>Record payout</Button>}</div><p className="text-sm text-muted-foreground">Total paid out: {gbp(payoutTotal(payouts))}</p></CardHeader>
      <CardContent className="space-y-3">
        {payouts.length === 0 ? <p className="text-sm text-muted-foreground">No payouts recorded.</p> : payouts.slice(currentPage * 25, (currentPage + 1) * 25).map(payout => <div key={payout.id} className="rounded-md border p-3"><div className="flex justify-between gap-3"><span className="text-sm">{format(new Date(`${payout.paid_on}T12:00:00`), 'dd MMM yyyy')}</span><span className="font-semibold tabular-nums">−{gbp(Number(payout.amount))}</span></div>{payout.note && <p className="mt-1 break-words text-sm text-muted-foreground">{payout.note}</p>}</div>)}
        {payouts.length > 25 && <div className="flex items-center justify-between gap-2"><Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous payouts</Button><span className="text-xs">Page {currentPage + 1} of {Math.ceil(payouts.length / 25)}</span><Button variant="outline" size="sm" disabled={(currentPage + 1) * 25 >= payouts.length} onClick={() => setPage(currentPage + 1)}>Next payouts</Button></div>}
      </CardContent>
    </Card>
    {canRecord && <Dialog open={open} onOpenChange={value => { if (!mutation.isPending) setOpen(value); }}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Record investor payout</DialogTitle><DialogDescription>Record money already paid to this investor. This reduces available funds, not opening capital or ROI. No bank payment is sent.</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (valid && !mutation.isPending) mutation.mutate(); }}>
        <div className="space-y-2"><Label htmlFor="payout-amount">Payout amount (£)</Label><Input id="payout-amount" type="number" min="0.01" step="0.01" inputMode="decimal" required value={amount} disabled={mutation.isPending} onChange={e => setAmount(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="payout-date">Payment date</Label><Input id="payout-date" type="date" required value={paidOn} disabled={mutation.isPending} onChange={e => setPaidOn(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="payout-note">Payout note (optional)</Label><Textarea id="payout-note" maxLength={500} value={note} disabled={mutation.isPending} onChange={e => setNote(e.target.value)} /><p className="text-xs text-muted-foreground">Do not include bank or card details. Recorded payouts are kept as financial history.</p></div>
        <p className="text-sm">Balance after payout: <strong>{newBalance == null ? 'Opening balance not set' : gbp(newBalance)}</strong></p>
        {valid && newBalance != null && newBalance < 0 && <p className="text-sm text-destructive">This payout exceeds available funds and will leave a negative balance.</p>}
        {mutation.error && <p role="alert" className="text-sm text-destructive">Payout not recorded: {mutation.error.message} You can retry.</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={!valid || mutation.isPending}>{mutation.isPending ? 'Recording…' : 'Save payout'}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>}
  </>;
}
