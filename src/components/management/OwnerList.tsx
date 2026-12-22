import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Search, Plus, Edit, Mail, Phone, Link2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import ConsignorManagementDialog from './ConsignorManagementDialog';
import { fetchAllRows } from '@/lib/fetchAll';
import { consignorContactIds } from '@/lib/contactDirectories';
import { ListCard, ListCardRow, ListCardActions, ListEmpty } from '@/components/ui/list-card';


interface Owner {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  preferred_contact: string | null;
  address: string | null;
  created_at: string;
}

interface OwnerListProps {
  onEdit: (owner: Owner) => void;
  onAdd: () => void;
}

export default function OwnerList({ onEdit, onAdd }: OwnerListProps) {
  const { businessId, hasRole } = useAuth();
  const canManagePortal = hasRole('admin', 'accountant');
  const [portalOwner, setPortalOwner] = useState<Owner | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: owners = [], isLoading: loading, isError, refetch } = useQuery({
    queryKey: ['consignor-directory', businessId],
    enabled: !!businessId,
    queryFn: async () => {
      const [contacts, bikes] = await Promise.all([
        fetchAllRows<Owner>((f, t) => supabase.from('external_owners')
          .select('id, name, email, phone, preferred_contact, address, created_at').eq('is_demo', false)
          .order('created_at', { ascending: false }).range(f, t)),
        fetchAllRows<{ external_owner_id: string | null; source: string }>((f, t) => supabase.from('bikes')
          .select('external_owner_id, source').eq('source', 'customer_consignment')
          .not('external_owner_id', 'is', null).range(f, t)),
      ]);
      const ids = consignorContactIds(bikes);
      return contacts.filter((contact) => ids.has(contact.id));
    },
  });

  const filteredOwners = owners.filter(owner =>
    searchTerm === '' ||
    owner.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (owner.email && owner.email.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (owner.phone && owner.phone.includes(searchTerm))
  );

  const getContactBadge = (method: string | null) => {
    if (!method) return null;
    
    const variants: Record<string, 'default' | 'secondary' | 'outline'> = {
      'email': 'default',
      'sms': 'secondary',
      'whatsapp': 'outline'
    };

    return (
      <Badge variant={variants[method] || 'outline'}>
        {method.charAt(0).toUpperCase() + method.slice(1)}
      </Badge>
    );
  };

  if (loading) {
    return <div className="flex justify-center p-8">Loading consignors...</div>;
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap gap-3 justify-between items-center">
          <CardTitle>Consignors ({filteredOwners.length})</CardTitle>
          <Button onClick={onAdd}>
            <Plus className="h-4 w-4 mr-2" />
            New consignor
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isError && <div role="alert" className="mb-4 text-sm">Could not load consignors. <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button></div>}
        <div className="flex gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search consignors..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Mobile cards */}
        <div className="space-y-3 md:hidden">
          {filteredOwners.length === 0 ? (
            <ListEmpty message="No consignors found" />
          ) : (
            filteredOwners.map((owner) => (
              <ListCard key={owner.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="font-semibold break-words">{owner.name}</div>
                  {getContactBadge(owner.preferred_contact)}
                </div>
                {owner.email && (
                  <div className="flex items-center gap-2 text-sm break-all">
                    <Mail className="h-3 w-3 shrink-0" />
                    {owner.email}
                  </div>
                )}
                {owner.phone && (
                  <div className="flex items-center gap-2 text-sm">
                    <Phone className="h-3 w-3 shrink-0" />
                    {owner.phone}
                  </div>
                )}
                <ListCardRow label="Address" value={owner.address || '—'} />
                <ListCardRow label="Added" value={new Date(owner.created_at).toLocaleDateString()} />
                <ListCardActions>
                  {canManagePortal && <Button variant="outline" className="w-full" onClick={() => setPortalOwner(owner)}><Link2 className="h-4 w-4 mr-2" />Portal & payouts</Button>}
                  <Button variant="outline" className="w-full" onClick={() => onEdit(owner)}>
                    <Edit className="h-4 w-4 mr-2" />
                    Edit consignor
                  </Button>
                </ListCardActions>
              </ListCard>
            ))
          )}
        </div>

        <div className="hidden md:block rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Preferred Method</TableHead>
                <TableHead>Address</TableHead>
                <TableHead>Added</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredOwners.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                    No consignors found
                  </TableCell>
                </TableRow>
              ) : (
                filteredOwners.map((owner) => (
                  <TableRow key={owner.id}>
                    <TableCell>
                      <div className="font-medium">{owner.name}</div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {owner.email && (
                          <div className="flex items-center gap-1 text-sm">
                            <Mail className="h-3 w-3" />
                            {owner.email}
                          </div>
                        )}
                        {owner.phone && (
                          <div className="flex items-center gap-1 text-sm">
                            <Phone className="h-3 w-3" />
                            {owner.phone}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {getContactBadge(owner.preferred_contact)}
                    </TableCell>
                    <TableCell>
                      <div className="max-w-32 truncate text-sm text-muted-foreground">
                        {owner.address || '-'}
                      </div>
                    </TableCell>
                    <TableCell>
                      {new Date(owner.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      {canManagePortal && <Button className="mr-2" variant="outline" size="sm" onClick={() => setPortalOwner(owner)}><Link2 className="h-4 w-4 mr-2" />Portal & payouts</Button>}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onEdit(owner)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      {portalOwner && <ConsignorManagementDialog owner={portalOwner} onClose={() => setPortalOwner(null)} />}
    </Card>
  );
}