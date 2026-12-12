import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/hooks/use-toast';
import type { InvestorAccount, InvestorDirectoryProfile } from '@/hooks/useInvestorReports';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  investor: InvestorDirectoryProfile;
  account: InvestorAccount | null;
}

export default function StartingBalanceDialog({ open, onOpenChange, investor, account }: Props) {
  const [balance, setBalance] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!open) return;
    setBalance(account == null ? '' : String(account.opening_balance));
    setNotes(account?.notes ?? '');
    setError('');
  }, [open, account]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(balance);
    if (balance.trim() === '' || !Number.isFinite(amount) || amount < 0) {
      setError('Enter an opening balance of zero or more.');
      return;
    }
    setSaving(true);
    setError('');
    const { error: saveError } = await supabase.rpc('set_investor_opening_balance', {
      _investor_id: investor.user_id,
      _opening_balance: amount,
      _notes: notes.trim(),
    });
    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      toast({ title: 'Opening balance not saved', description: saveError.message, variant: 'destructive' });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['investor-reports'] });
    toast({ title: 'Opening balance saved', description: `${investor.name}'s investor reports have been updated.` });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Opening balance</DialogTitle>
          <DialogDescription>Set {investor.name}'s original cash contribution. Bike purchase costs are reported separately.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="opening-balance">Starting balance (£)</Label>
            <Input id="opening-balance" type="number" min="0" step="0.01" inputMode="decimal" value={balance} onChange={(event) => setBalance(event.target.value)} placeholder="10000.00" autoFocus required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="opening-balance-notes">Balance note (optional)</Label>
            <Textarea id="opening-balance-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} placeholder="Initial bank transfer received…" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save balance</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
