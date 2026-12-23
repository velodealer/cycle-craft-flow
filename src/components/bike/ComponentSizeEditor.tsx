import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { COMPONENT_SIZE_FIELDS, componentSizeValues, componentSizeAttributes } from '@/lib/componentSizes';
import type { FittedPart } from '../../../supabase/functions/_shared/fitted-part';
import type { Json } from '@/integrations/supabase/types';

export default function ComponentSizeEditor({ bikeId, part, onSaved }: { bikeId: string; part: FittedPart; onSaved: (attributes: Record<string, unknown>) => void }) {
  const [values, setValues] = useState(() => componentSizeValues(part.slot, part.attributes, part.description));
  const [saving, setSaving] = useState(false);
  const fields = COMPONENT_SIZE_FIELDS[part.slot];
  if (!fields || !part.id) return null;

  const save = async () => {
    setSaving(true);
    try {
      const attributes = componentSizeAttributes(part.slot, values, part.attributes);
      const { error } = await supabase.from('bike_components')
        .update({ attributes: attributes as Json })
        .eq('id', part.id).eq('bike_id', bikeId).eq('component_id', part.component_id)
        .select('id').single();
      if (error) throw error;
      onSaved(attributes);
      toast({ title: 'Part sizes saved for this bike' });
    } catch (error) {
      toast({ title: 'Could not save part sizes', description: (error as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2 pt-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {fields.map((field) => (
          <div key={field.key}>
            <Label htmlFor={`size-${part.id}-${field.key}`}>{field.label}</Label>
            <Input id={`size-${part.id}-${field.key}`} type={field.number ? 'number' : 'text'}
              step={field.integer ? '1' : 'any'} min={field.number ? '0' : undefined}
              maxLength={100} placeholder={field.placeholder} value={values[field.key]}
              disabled={saving} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Sizes fitted to this bike only. The saved part and other bikes stay unchanged.</p>
      <Button type="button" size="sm" variant="outline" disabled={saving} onClick={save}>
        {saving ? 'Saving sizes…' : `Save ${part.slot} sizes`}
      </Button>
    </div>
  );
}