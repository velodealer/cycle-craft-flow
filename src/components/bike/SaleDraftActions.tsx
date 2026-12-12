import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import RecordSaleDialog from './RecordSaleDialog';
import { toast } from 'sonner';

export default function SaleDraftActions({ bikeId, onChanged }: { bikeId: string; onChanged: () => void }) {
  const queryClient = useQueryClient();
  const [bike, setBike] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const changed = () => {
    queryClient.invalidateQueries({ queryKey: ['sale-drafts'] });
    onChanged();
  };
  const reopen = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from('bikes').select('*').eq('id', bikeId).single();
      if (error) throw error;
      return data;
    },
    onSuccess: setBike,
    onError: (error: Error) => toast.error(`Could not reopen the sale draft: ${error.message}`),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('sale_drafts').delete().eq('bike_id', bikeId);
      if (error) throw error;
    },
    onSuccess: () => { setConfirmDelete(false); toast.success('Sale draft deleted — the bike is unchanged'); changed(); },
    onError: (error: Error) => toast.error(`Could not delete the sale draft: ${error.message}`),
  });
  return (
    <div className="mt-2 space-y-1" onClick={(event) => event.stopPropagation()}>
      <p className="text-xs font-medium">Sale draft saved · not invoiced</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={reopen.isPending} onClick={() => reopen.mutate()}>Reopen sale draft</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDelete(true)}>Delete sale draft</Button>
      </div>
      {bike && <RecordSaleDialog isOpen onClose={() => setBike(null)} bike={bike} onSuccess={changed} />}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete sale draft?</AlertDialogTitle><AlertDialogDescription>This removes the saved potential sale only. The bike, stock, invoices and courier bookings are unchanged.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={remove.isPending}>Keep draft</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={(event) => { event.preventDefault(); remove.mutate(); }}>Delete draft</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}