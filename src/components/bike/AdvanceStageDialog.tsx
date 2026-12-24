import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import PhotoUpload from '@/components/PhotoUpload';
import { usePhotoUploading } from '@/utils/photoUpload';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/hooks/use-toast';
import { syncShopifyQuietly } from '@/services/shopify';
import { syncEbayQuietly } from '@/services/ebay';
import { ensureInspectionQuietly } from '@/services/inspectabike';
import { logActivity } from '@/lib/activity';

const advanceStageSchema = z.object({
  notes: z.string().optional(),
});

interface AdvanceStageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  bike: any;
  nextStage: string;
  nextStageLabel: string;
  onSuccess: () => void;
}

export default function AdvanceStageDialog({ 
  isOpen, 
  onClose, 
  bike, 
  nextStage, 
  nextStageLabel, 
  onSuccess 
}: AdvanceStageDialogProps) {
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const uploadingPhoto = usePhotoUploading();
  const { profile } = useAuth();

  const form = useForm<z.infer<typeof advanceStageSchema>>({
    resolver: zodResolver(advanceStageSchema),
    defaultValues: {
      notes: '',
    },
  });

  const onSubmit = async (values: z.infer<typeof advanceStageSchema>) => {
    if (!profile) {
      toast({
        title: 'Error',
        description: 'You must be logged in to advance stages',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    try {
      // One server step: stage, photos, history and stage note together.
      const note = values.notes?.trim() || '';
      const { error: stageError } = await supabase.rpc('change_bike_stage' as any, {
        _bike_id: bike.id,
        _status: nextStage,
        _summary: `Moved to ${nextStageLabel}`,
        _note: note || null,
        _photos: photos.length ? photos : null,
        _fulfilment_note: [note, photos.length ? `${photos.length} photo(s) added at this stage.` : ''].filter(Boolean).join('\n\n') || null,
      });
      if (stageError) throw stageError;

      if (nextStage === 'ready' || nextStage === 'listed') {
        void syncShopifyQuietly(bike.id, 'list');
        void syncEbayQuietly(bike.id, 'list');
      }
      if (nextStage === 'inspection') {
        void ensureInspectionQuietly(bike.id);
      }

      toast({
        title: 'Stage Updated',
        description: `Bike moved to ${nextStageLabel}`,
      });

      onSuccess();
      onClose();
      form.reset();
      setPhotos([]);

    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    onClose();
    form.reset();
    setPhotos([]);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Move to {nextStageLabel}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (Optional)</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder={`Add notes about moving to ${nextStageLabel}...`}
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div>
              <FormLabel>Photos (Optional)</FormLabel>
              <PhotoUpload
                bucket="bike-photos"
                path={`bike-${bike.id}/stage-${nextStage}`}
                photos={photos}
                onChange={setPhotos}
                maxPhotos={5}
              />
            </div>

            <div className="flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || uploadingPhoto}>
                {submitting ? 'Updating...' : `Move to ${nextStageLabel}`}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}