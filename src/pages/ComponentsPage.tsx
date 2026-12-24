import { useSearchParams } from 'react-router-dom';
import ComponentList from '@/components/components/ComponentList';
import SupplierPartsTab from '@/components/parts/SupplierPartsTab';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/velo/PageShell';

export default function ComponentsPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'suppliers' ? 'suppliers' : 'library';
  return (
    <div className="space-y-4">
      <PageHeader
        title="Components"
        description="Your component library for bike specifications, and your suppliers' parts lists."
      />
      <Tabs value={tab} onValueChange={(v) => setParams(v === 'suppliers' ? { tab: 'suppliers' } : {}, { replace: true })} className="space-y-4">
        <TabsList>
          <TabsTrigger value="library">Your components</TabsTrigger>
          <TabsTrigger value="suppliers">Supplier parts</TabsTrigger>
        </TabsList>
        <TabsContent value="library"><ComponentList /></TabsContent>
        <TabsContent value="suppliers"><SupplierPartsTab /></TabsContent>
      </Tabs>
    </div>
  );
}
