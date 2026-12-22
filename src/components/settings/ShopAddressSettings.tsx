import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Save, Store } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

export const SHOP_ADDRESS_KEY = 'shop_address';

/** The dealership's own shop address (a dealership setting, not a customer record). */
export default function ShopAddressSettings({ onSaved }: { onSaved?: () => void }) {
  const { businessId } = useAuth();
  const key = `${SHOP_ADDRESS_KEY}:${businessId}`;
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!businessId) return;
    let active = true;
    supabase.from('app_settings').select('value').eq('key', key).maybeSingle().then(({ data }) => {
      if (!active) return;
      if (typeof data?.value === 'string') { setAddress(data.value); setSaved(true); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [businessId, key]);

  const save = async () => {
    const clean = address.trim();
    if (clean.length < 5) { toast.error('Enter your shop address'); return; }
    if (clean.length > 500) { toast.error('The address is too long (500 characters at most)'); return; }
    setSaving(true);
    const { error } = await supabase.from('app_settings')
      .upsert({ key, business_id: businessId, value: clean as never }, { onConflict: 'key' });
    setSaving(false);
    if (error) { toast.error(`Could not save: ${error.message}`); return; }
    setSaved(true);
    toast.success('Shop address saved');
    onSaved?.();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Store className="h-5 w-5" /> Shop address</CardTitle>
        <CardDescription>Where your shop is. Include the street, town and postcode.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="shop-address">Address</Label>
          <Textarea id="shop-address" rows={4} maxLength={500} value={address} disabled={loading}
            placeholder={'12 High Street\nLeeds\nLS1 4AB'} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <Button data-tour={saved ? undefined : 'shop-address'} onClick={save} disabled={loading || saving}>
          <Save className="mr-2 h-4 w-4" /> {saving ? 'Saving…' : 'Save address'}
        </Button>
      </CardContent>
    </Card>
  );
}
