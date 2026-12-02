import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BikeList from '@/components/management/BikeList';
import BikeForm from '@/components/management/BikeForm';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PageHeader } from '@/components/velo/PageShell';
import { Button } from '@/components/ui/button';
import { FileSpreadsheet } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

const BikeExcelImportDialog = lazy(() => import('@/components/management/BikeExcelImportDialog'));

export default function BikesPage() {
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showImport, setShowImport] = useState(false);
  const { profile, isSuperAdmin } = useAuth();

  const handleView = (bike: any) => {
    navigate(`/bikes/${bike.id}`);
  };

  const handleAdd = () => {
    setShowForm(true);
  };

  const handleSuccess = () => {
    setShowForm(false);
    setRefreshKey(prev => prev + 1);
  };

  return (
    <div>
      <PageHeader
        title="Bikes"
        description="Every bike in the book — stage, location, price and margin."
        actions={!isSuperAdmin && (profile?.role === 'admin' || profile?.role === 'accountant') ? <Button variant="outline" onClick={() => setShowImport(true)}><FileSpreadsheet className="mr-2 h-4 w-4" />Import from Excel</Button> : undefined}
      />

      <BikeList
        key={refreshKey}
        onEdit={handleView}
        onAdd={handleAdd}
      />

      {showImport && <Suspense fallback={<p className="text-sm text-muted-foreground">Opening Excel import…</p>}><BikeExcelImportDialog open={showImport} onOpenChange={setShowImport} onImported={() => setRefreshKey(prev => prev + 1)} /></Suspense>}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display">Add bike</DialogTitle>
          </DialogHeader>
          <BikeForm
            bike={null}
            onSuccess={handleSuccess}
            onCancel={() => setShowForm(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
