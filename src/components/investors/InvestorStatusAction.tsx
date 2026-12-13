import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export default function InvestorStatusAction({ investorId, name, isActive }: { investorId: string; name: string; isActive: boolean }) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('set_investor_status', { _investor_id: investorId, _is_active: !isActive });
      if (error) throw error;
    },
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['investor-reports'] }); setOpen(false); },
  });
  const action = isActive ? 'Set inactive' : 'Set active';
  return <>
    <Button size="sm" variant="outline" aria-label={`${action}: ${name}`} onClick={() => { mutation.reset(); setOpen(true); }}>{action}</Button>
    <Dialog open={open} onOpenChange={value => { if (!mutation.isPending) setOpen(value); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{isActive ? 'Set investor inactive' : 'Set investor active'}</DialogTitle><DialogDescription>Mark {name} as {isActive ? 'inactive' : 'active'}. This only changes their status in investor reports. Balances, bike allocations, investment history and staff sign-in stay unchanged.</DialogDescription></DialogHeader>
        {mutation.error && <p role="alert" className="text-sm text-destructive">{mutation.error.message}</p>}
        <DialogFooter><Button variant="outline" disabled={mutation.isPending} onClick={() => setOpen(false)}>Cancel</Button><Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? 'Saving…' : action}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
