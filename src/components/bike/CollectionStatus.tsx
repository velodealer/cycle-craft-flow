import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Truck, RefreshCw, MapPin, Phone, Mail, Calendar } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import LinkCourierOrderDialog from '@/components/logistics/LinkCourierOrderDialog';
import BookDeliveryDialog from './BookDeliveryDialog';
import { bookingFailure } from '@/lib/bookingError';

interface CollectionStatusProps {
  bikeId: string;
  /** 'inbound' = collection from the seller, 'outbound' = delivery to the buyer. */
  direction?: 'inbound' | 'outbound';
  onUpdate?: () => void;
  embedded?: boolean;
}

export function CollectionStatus({ bikeId, direction = 'inbound', onUpdate, embedded = false }: CollectionStatusProps) {
  const [collection, setCollection] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [needsOverride, setNeedsOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const isOutbound = direction === 'outbound';

  useEffect(() => {
    loadCollection();
  }, [bikeId, direction]);

  const loadCollection = async () => {
    const { data, error } = await supabase
      .from('bike_collections')
      .select('*')
      .eq('bike_id', bikeId)
      .eq('direction', direction)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error) {
      setCollection(data ?? null);
    }
    setLoading(false);
  };


  const handleRetry = async () => {
    if (!collection) return;

    setRetrying(true);
    try {
      const { data, error } = isOutbound
        ? await supabase.functions.invoke('create-delivery-order', {
            body: {
              bike_id: bikeId,
              receiver_name: collection.receiver_name,
              receiver_email: collection.receiver_email,
              receiver_phone: collection.receiver_phone,
              receiver_street: collection.receiver_street,
              receiver_city: collection.receiver_city,
              receiver_postcode: collection.receiver_postcode,
              receiver_country: collection.receiver_country,
              delivery_instructions: collection.delivery_instructions,
              override_reason: overrideReason.trim() || undefined,
            },
          })
        : await supabase.functions.invoke('create-collection-order', {
            body: {
              bike_id: bikeId,
              sender_name: collection.sender_name,
              sender_email: collection.sender_email,
              sender_phone: collection.sender_phone,
              address_street: collection.address_street,
              address_city: collection.address_city,
              address_postcode: collection.address_postcode,
              address_country: collection.address_country,
              delivery_instructions: collection.delivery_instructions,
            },
          });

      const failure = await bookingFailure(data, error);
      if (failure) {
        if (isOutbound && failure.deferredJobs) setNeedsOverride(true);
        throw new Error(failure.message);
      }

      toast({ title: isOutbound ? 'Delivery rebooked successfully' : 'Collection rescheduled successfully' });
      loadCollection();
      onUpdate?.();
    } catch (error: any) {
      toast({ 
        title: 'Failed to retry',
        description: error.message,
        variant: 'destructive'
      });
    } finally {
      setRetrying(false);
    }
  };


  if (loading) return null;
  if (!collection) {
    const emptyState = (
      <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">{isOutbound ? 'Delivery' : 'Collection'}</p>
          <p className="text-sm text-muted-foreground">No {isOutbound ? 'delivery' : 'collection'} linked</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isOutbound && <BookDeliveryDialog bikeId={bikeId} onBooked={() => { loadCollection(); onUpdate?.(); }} />}
          <LinkCourierOrderDialog
            bikeId={bikeId}
            direction={direction}
            triggerLabel={isOutbound ? 'Link existing delivery' : 'Link existing collection'}
            onLinked={() => { loadCollection(); onUpdate?.(); }}
          />
        </div>
      </div>
    );

    if (embedded) return emptyState;

    return (
      <div className="flex justify-end">
        {emptyState}
      </div>
    );
  }

  const getStatusBadge = () => {
    const statusMap: Record<string, { variant: 'default' | 'secondary' | 'destructive', label: string }> = {
      pending: { variant: 'secondary', label: 'Pending' },
      scheduled: { variant: 'default', label: 'Scheduled' },
      driver_to_collection: { variant: 'default', label: 'Driver En Route' },
      collected: { variant: 'default', label: 'Collected' },
      driver_to_delivery: { variant: 'default', label: 'In Transit' },
      in_transit: { variant: 'default', label: 'In Transit' },
      delivered: { variant: 'default', label: 'Delivered' },
      cancelled: { variant: 'destructive', label: 'Cancelled' },
      failed: { variant: 'destructive', label: 'Failed' }
    };
    
    const status = statusMap[collection.status] || { variant: 'secondary', label: collection.status };
    
    return (
      <Badge variant={status.variant}>
        {status.label}
      </Badge>
    );
  };

  const canRetry = collection.status === 'failed' || collection.error_message;

  const details = (
    <div className="space-y-4 py-4 first:pt-0 last:pb-0">
      {embedded && (
        <div className="flex items-center justify-between gap-3">
          <p className="font-medium">{isOutbound ? 'Delivery' : 'Collection'}</p>
          {getStatusBadge()}
        </div>
      )}

      <div className="flex items-center justify-between">
        {!embedded && getStatusBadge()}
        {canRetry && (
          <Button 
            size="sm" 
            variant="outline"
            onClick={handleRetry}
            disabled={retrying}
          >
            <RefreshCw className={`h-3 w-3 mr-1 ${retrying ? 'animate-spin' : ''}`} />
            Retry
          </Button>
        )}
      </div>

      {collection.tracking_number && (
        <div>
          <p className="text-sm text-muted-foreground">Tracking Number</p>
          <p className="font-mono text-sm break-all">{collection.tracking_number}</p>
        </div>
      )}

      {isOutbound && needsOverride && (
        <div className="space-y-2">
          <Label htmlFor={`retry-override-${bikeId}`}>Delivery override reason (owner/admin)</Label>
          <Input id={`retry-override-${bikeId}`} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} />
          <p className="text-xs text-muted-foreground">Enter your reason, then select Retry. Only a Dealership Owner or Administrator can override unfinished deferred jobs.</p>
        </div>
      )}

      {collection.scheduled_date && (
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <div>
            <p className="text-sm text-muted-foreground">Scheduled for</p>
            <p className="text-sm">{new Date(collection.scheduled_date).toLocaleDateString()}</p>
          </div>
        </div>
      )}

      <div className="space-y-2 pt-2 border-t">
        <p className="text-sm font-medium">{isOutbound ? 'Delivery Address' : 'Pickup Details'}</p>
        <div className="space-y-1 text-sm text-muted-foreground">
          <div className="flex items-start gap-2">
            <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <div>
              <p>{isOutbound ? collection.receiver_name : collection.sender_name}</p>
              <p>{isOutbound ? collection.receiver_street : collection.address_street}</p>
              <p>
                {isOutbound ? collection.receiver_city : collection.address_city}
                {', '}
                {isOutbound ? collection.receiver_postcode : collection.address_postcode}
              </p>
            </div>
          </div>
          {(isOutbound ? collection.receiver_phone : collection.sender_phone) && (
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4" />
              <p>{isOutbound ? collection.receiver_phone : collection.sender_phone}</p>
            </div>
          )}
          {(isOutbound ? collection.receiver_email : collection.sender_email) && (
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4" />
              <p className="break-all">{isOutbound ? collection.receiver_email : collection.sender_email}</p>
            </div>
          )}
        </div>
      </div>

      {collection.delivery_instructions && (
        <div className="pt-2 border-t">
          <p className="text-sm font-medium">Instructions</p>
          <p className="text-sm text-muted-foreground">{collection.delivery_instructions}</p>
        </div>
      )}

      {collection.error_message && (
        <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3">
          <p className="text-sm font-medium text-destructive mb-1">Error</p>
          <p className="text-sm text-destructive">{collection.error_message}</p>
        </div>
      )}
    </div>
  );

  if (embedded) return details;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Truck className="h-5 w-5" />
          {isOutbound ? 'Delivery Status' : 'Collection Status'}
        </CardTitle>

      </CardHeader>
      <CardContent>{details}</CardContent>
    </Card>
  );
}
