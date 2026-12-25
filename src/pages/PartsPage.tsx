import { useState } from 'react';
import PartList from '@/components/management/PartList';
import PartForm from '@/components/management/PartForm';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader, Panel } from '@/components/velo/PageShell';
import { useAuth } from '@/hooks/useAuth';
import { hidesFinancials } from '@/lib/staffRoles';
import HistoricalParts from '@/components/parts/HistoricalParts';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export default function PartsPage() {
  const { roles, hasRole } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const [selectedPart, setSelectedPart] = useState<any>(null);
  const [showForm, setShowForm] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleEdit = (part: any) => {
    setSelectedPart(part);
    setShowForm(true);
  };

  const handleAdd = () => {
    setSelectedPart(null);
    setShowForm(true);
  };

  const handleSuccess = () => {
    setShowForm(false);
    setSelectedPart(null);
    setRefreshKey(prev => prev + 1);
  };

  const handleCancel = () => {
    setShowForm(false);
    setSelectedPart(null);
  };

  return (
    <div>
      <PageHeader
        title="Parts"
        description={financialsHidden ? "Parts stock and suppliers — what's on the shelf and what's fitted." : "Parts stock, suppliers and cost — what's on the shelf and what's fitted."}
      />

      {!financialsHidden && hasRole('owner', 'admin', 'accountant', 'customer_service') ? (
        <Tabs defaultValue="stock">
          <TabsList><TabsTrigger value="stock">Stock parts</TabsTrigger><TabsTrigger value="historical">Historical sold parts</TabsTrigger></TabsList>
          <TabsContent value="stock"><PartList key={refreshKey} onEdit={handleEdit} onAdd={handleAdd} /></TabsContent>
          <TabsContent value="historical"><HistoricalParts /></TabsContent>
        </Tabs>
      ) : <PartList key={refreshKey} onEdit={handleEdit} onAdd={handleAdd} />}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              <span className="font-display">{selectedPart ? 'Edit part' : 'Add part'}</span>
            </DialogTitle>
          </DialogHeader>
          <PartForm
            part={selectedPart}
            onSuccess={handleSuccess}
            onCancel={handleCancel}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}