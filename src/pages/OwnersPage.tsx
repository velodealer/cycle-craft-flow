import { useState } from 'react';
import OwnerList from '@/components/management/OwnerList';
import OwnerForm from '@/components/management/OwnerForm';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/velo/PageShell';
import { useQueryClient } from '@tanstack/react-query';

export default function OwnersPage() {
  const [selectedOwner, setSelectedOwner] = useState<any>(null);
  const [showForm, setShowForm] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const qc = useQueryClient();

  const handleEdit = (owner: any) => {
    setSelectedOwner(owner);
    setShowForm(true);
  };

  const handleAdd = () => {
    setSelectedOwner(null);
    setShowForm(true);
  };

  const handleSuccess = () => {
    qc.invalidateQueries({ queryKey: ['consignor-directory'] });
    qc.invalidateQueries({ queryKey: ['customers'] });
    setShowForm(false);
    setSelectedOwner(null);
    setRefreshKey(prev => prev + 1);
  };

  const handleCancel = () => {
    setShowForm(false);
    setSelectedOwner(null);
  };

  return (
    <div>
      <PageHeader
        title="Consignors"
        description="People with consigned bikes, including those who also buy from you. New contacts appear here once a consigned bike is linked."
      />

      <OwnerList key={refreshKey} onEdit={handleEdit} onAdd={handleAdd} />

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              <span className="font-display">{selectedOwner ? 'Edit consignor' : 'New consignor'}</span>
            </DialogTitle>
          </DialogHeader>
          <OwnerForm compact
            owner={selectedOwner}
            onSuccess={handleSuccess}
            onCancel={handleCancel}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}