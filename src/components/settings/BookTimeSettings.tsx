import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Clock } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { DEFAULT_BOOK_MINUTES, TASK_LABELS, TASK_TYPES, type TaskType } from '@/lib/staffHours';

export default function BookTimeSettings() {
  const { businessId, profile } = useAuth();
  const canEdit = profile?.role === 'admin' || profile?.role === 'owner';
  const key = `book_times:${businessId}`;
  const [values, setValues] = useState<Record<TaskType, string>>(
    Object.fromEntries(TASK_TYPES.map((t) => [t, String(DEFAULT_BOOK_MINUTES[t])])) as Record<TaskType, string>,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!businessId) return;
    supabase.from('app_settings').select('value').eq('key', key).maybeSingle().then(({ data }) => {
      const saved = (data?.value ?? {}) as Record<string, number>;
      setValues((cur) => {
        const next = { ...cur };
        for (const t of TASK_TYPES) if (typeof saved[t] === 'number') next[t] = String(saved[t]);
        return next;
      });
    });
  }, [businessId, key]);

  const save = async () => {
    const value: Record<string, number> = {};
    for (const t of TASK_TYPES) {
      const n = Number(values[t]);
      if (!Number.isFinite(n) || n < 0 || n > 2880) {
        toast.error(`${TASK_LABELS[t]} must be between 0 and 2,880 minutes`);
        return;
      }
      value[t] = Math.round(n);
    }
    setSaving(true);
    const { error } = await supabase.from('app_settings')
      .upsert({ key, business_id: businessId, value: value as never }, { onConflict: 'key' });
    setSaving(false);
    if (error) toast.error(`Could not save: ${error.message}`);
    else toast.success('Book times saved — new tasks use these times');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Clock className="h-5 w-5" /> Book times</CardTitle>
        <CardDescription>
          Standard minutes credited to a staff member when they finish each task. Repairs use their own book time
          when set on the job, otherwise the repair default. Changes apply to tasks finished from now on.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {TASK_TYPES.map((t) => (
            <div key={t} className="space-y-1">
              <Label htmlFor={`book-${t}`}>{TASK_LABELS[t]}{t === 'repair' ? ' (default)' : ''} — minutes</Label>
              <Input id={`book-${t}`} type="number" min={0} max={2880} inputMode="numeric" disabled={!canEdit}
                value={values[t]} onChange={(e) => setValues((v) => ({ ...v, [t]: e.target.value }))} />
            </div>
          ))}
        </div>
        {canEdit && <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save book times'}</Button>}
      </CardContent>
    </Card>
  );
}
