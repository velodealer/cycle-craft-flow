import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Search, ExternalLink, Copy, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import BikeThumbnail from "@/components/bike/BikeThumbnail";
import { ListCard, ListCardRow, ListCardActions } from "@/components/ui/list-card";


interface Collection {
  id: string;
  bike_id: string;
  status: string;
  tracking_number: string | null;
  order_id: string | null;
  direction: 'inbound' | 'outbound';
  receiver_name: string | null;
  receiver_email: string | null;
  receiver_street: string | null;
  receiver_city: string | null;
  receiver_postcode: string | null;
  sender_name: string;
  sender_email: string;
  address_street: string;
  address_city: string;
  address_postcode: string;
  scheduled_date: string | null;
  created_at: string;
  bikes: {
    make: string;
    model: string;
    frame_number: string | null;
    photos: string[] | null;
    listing_photos: string[] | null;
  } | null;
}

interface LogisticsListProps {
  status: "active" | "completed";
}

const LogisticsList = ({ status }: LogisticsListProps) => {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const { toast } = useToast();
  const navigate = useNavigate();

  const loadCollections = async (refreshRemote = false) => {
    try {
      setLoading(true);
      
      const statuses = status === "active" 
        ? ["created", "pending", "scheduled", "driver_to_collection", "collected", "driver_to_delivery"]
        : ["delivered", "cancelled", "failed"];

      const { data, error } = await supabase
        .from("bike_collections")
        .select(`
          *,
          bikes (
            make,
            model,
            frame_number,
            photos,
            listing_photos
          )
        `)
        .in("status", statuses)
        .order("created_at", { ascending: false });

      if (error) throw error;
      let next = (data || []) as Collection[];
      if (refreshRemote) {
        const results = await Promise.allSettled(
          next.filter((item) => item.order_id).map((item) =>
            supabase.functions.invoke('cycle-courier-order-sync', { body: { collection_id: item.id } }),
          ),
        );
        if (results.some((result) => result.status === 'fulfilled')) {
          const refreshed = await supabase
            .from('bike_collections')
            .select('*, bikes(make, model, frame_number, photos, listing_photos)')
            .in('status', statuses)
            .order('created_at', { ascending: false });
          if (!refreshed.error) next = (refreshed.data || []) as Collection[];
        }
      }
      setCollections(next);
    } catch (error: any) {
      toast({
        title: "Error loading collections",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCollections();
  }, [status]);

  const getStatusBadge = (status: string, orderId: string | null) => {
    const variants: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
      created: { variant: "secondary", label: "Created" },
      pending: { variant: "secondary", label: orderId ? "Pending" : "Awaiting booking" },
      scheduled: { variant: "default", label: "Scheduled" },
      driver_to_collection: { variant: "default", label: "Driver En Route" },
      collected: { variant: "default", label: "Collected" },
      driver_to_delivery: { variant: "default", label: "In Transit" },
      delivered: { variant: "default", label: "Delivered" },
      cancelled: { variant: "outline", label: "Cancelled" },
      failed: { variant: "destructive", label: "Failed" },
    };

    const statusInfo = variants[status] || { variant: "outline" as const, label: status };
    return <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>;
  };

  const copyTrackingNumber = (trackingNumber: string) => {
    navigator.clipboard.writeText(trackingNumber);
    toast({
      title: "Copied",
      description: "Tracking number copied to clipboard",
    });
  };

  const filteredCollections = collections.filter((collection) => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      collection.bikes?.make.toLowerCase().includes(query) ||
      collection.bikes?.model.toLowerCase().includes(query) ||
      collection.sender_name.toLowerCase().includes(query) ||
      collection.receiver_name?.toLowerCase().includes(query) ||
      collection.tracking_number?.toLowerCase().includes(query) ||
      collection.order_id?.toLowerCase().includes(query)
    );
  });

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground">Loading collections...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by bike, customer, or tracking number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Button variant="outline" size="icon" onClick={() => loadCollections(true)} title="Refresh from Cycle Courier Co">
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {filteredCollections.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          {searchQuery ? "No collections found matching your search" : "No collections found"}
        </div>
      ) : (
        <>
        {/* Mobile cards */}
        <div className="space-y-3 md:hidden">
          {filteredCollections.map((collection) => (
            <ListCard key={collection.id}>
              <div className="flex items-start justify-between gap-3">
                <BikeThumbnail
                  photos={collection.bikes?.photos}
                  listingPhotos={(collection.bikes as any)?.listing_photos}
                  alt={collection.bikes ? `${collection.bikes.make} ${collection.bikes.model}` : 'Bike'}
                  className="h-16 w-16"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold break-words">
                    {collection.bikes ? `${collection.bikes.make} ${collection.bikes.model}` : 'Unknown bike'}
                  </div>
                  {collection.bikes?.frame_number && (
                    <div className="text-xs text-muted-foreground">{collection.bikes.frame_number}</div>
                  )}
                </div>
                {getStatusBadge(collection.status, collection.order_id)}
              </div>
              <ListCardRow
                label="Tracking"
                value={
                  collection.tracking_number ? (
                    <button
                      className="font-mono text-sm underline underline-offset-2"
                      onClick={() => copyTrackingNumber(collection.tracking_number!)}
                    >
                      {collection.tracking_number}
                      <Copy className="inline h-3 w-3 ml-1" />
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">Awaiting tracking</span>
                  )

                }
              />
              <ListCardRow
                label={collection.direction === 'outbound' ? 'Buyer' : 'Sender'}
                value={
                  <span>
                    {collection.direction === 'outbound' ? collection.receiver_name : collection.sender_name}
                    <span className="block text-xs text-muted-foreground">{collection.direction === 'outbound' ? collection.receiver_email : collection.sender_email}</span>
                  </span>
                }
              />
              <ListCardRow
                label="Address"
                value={
                  <span>
                    {collection.direction === 'outbound' ? collection.receiver_street : collection.address_street}
                    <span className="block text-xs text-muted-foreground">
                      {collection.direction === 'outbound' ? collection.receiver_city : collection.address_city}, {collection.direction === 'outbound' ? collection.receiver_postcode : collection.address_postcode}
                    </span>
                  </span>
                }
              />
              <ListCardRow
                label="Scheduled"
                value={
                  collection.scheduled_date
                    ? format(new Date(collection.scheduled_date), 'MMM d, yyyy HH:mm')
                    : '—'
                }
              />
              <ListCardRow label="Created" value={format(new Date(collection.created_at), 'MMM d, yyyy')} />
              <ListCardActions>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => collection.order_id ? window.open(`https://booking.cyclecourierco.com/orders/${encodeURIComponent(collection.order_id)}`, '_blank', 'noopener,noreferrer') : navigate(`/bikes?bike=${collection.bike_id}`)}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  {collection.order_id ? 'Open courier order' : 'Open bike'}
                </Button>
              </ListCardActions>
            </ListCard>
          ))}
        </div>

        <div className="hidden md:block rounded-md border overflow-hidden">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-[30%]">Bike</TableHead>
                <TableHead className="w-[14%]">Status</TableHead>
                <TableHead className="w-[24%]">Tracking</TableHead>
                <TableHead className="w-[24%]">Movement</TableHead>
                <TableHead className="w-[8%]"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCollections.map((collection) => (
                <TableRow key={collection.id}>
                  <TableCell className="font-medium">
                    {collection.bikes ? (
                      <div className="flex items-center gap-3">
                        <BikeThumbnail
                          photos={collection.bikes.photos}
                          listingPhotos={(collection.bikes as any)?.listing_photos}
                          alt={`${collection.bikes.make} ${collection.bikes.model}`}
                          className="h-12 w-12"
                        />
                        <div>
                        <div>{collection.bikes.make} {collection.bikes.model}</div>
                        {collection.bikes.frame_number && (
                          <div className="text-xs text-muted-foreground">
                            {collection.bikes.frame_number}
                          </div>
                        )}
                        </div>
                      </div>
                    ) : (
                      "Unknown"
                    )}
                  </TableCell>
                  <TableCell>{getStatusBadge(collection.status, collection.order_id)}</TableCell>
                  <TableCell>
                    {collection.tracking_number ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm">{collection.tracking_number}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => copyTrackingNumber(collection.tracking_number!)}
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    ) : <span className="text-xs text-muted-foreground">Awaiting tracking</span>}

                  </TableCell>
                   <TableCell>
                    <div className="text-sm">
                       <div className="font-medium">{collection.direction === 'outbound' ? collection.receiver_name : collection.sender_name}</div>
                       <div className="truncate text-muted-foreground">{collection.direction === 'outbound' ? collection.receiver_city : collection.address_city}, {collection.direction === 'outbound' ? collection.receiver_postcode : collection.address_postcode}</div>
                       <div className="text-xs text-muted-foreground">{collection.scheduled_date ? format(new Date(collection.scheduled_date), "dd MMM yyyy") : 'Date not set'}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                       onClick={() => collection.order_id ? window.open(`https://booking.cyclecourierco.com/orders/${encodeURIComponent(collection.order_id)}`, '_blank', 'noopener,noreferrer') : navigate(`/bikes?bike=${collection.bike_id}`)}
                       title={collection.order_id ? 'Open Cycle Courier Co order' : 'Open bike'}
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        </>
      )}
    </div>
  );
};

export default LogisticsList;
