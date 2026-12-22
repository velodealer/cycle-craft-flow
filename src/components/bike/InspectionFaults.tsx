import { useCallback, useEffect, useState } from 'react';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { DEMO_SAMPLE } from '@/lib/walkthroughContent';
import { functionErrorMessage } from '@/services/inspectabike';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AlertTriangle, Check, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { canEditManualFault, isManualFault } from '@/lib/manualFault';
import { hidesFinancials } from '@/lib/staffRoles';

interface Props {
  bikeId: string;
  onUpdate?: () => void;
  /** Bike stage; issues can be added by hand until the bike is listed or sold. */
  bikeStatus?: string;
}

const ADD_STAGES = ['inspection', 'pending_approval', 'repair', 'photos', 'ready'];
const EMPTY_FORM = { title: '', component: '', description: '', parts_cost: '', labour_cost: '' };

const fmt = (n: number | null | undefined) => `£${Number(n ?? 0).toFixed(2)}`;

const STATUS_LABEL: Record<string, string> = {
  reported: 'Awaiting approval',
  approved: 'Approved',
  declined: 'Declined',
  awaiting_part: 'Awaiting part',
  repaired: 'Repaired',
};

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  reported: 'destructive',
  approved: 'default',
  declined: 'outline',
  awaiting_part: 'secondary',
  repaired: 'default',
};

export default function InspectionFaults({ bikeId, onUpdate, bikeStatus }: Props) {
  const { profile, hasRole, roles } = useAuth();
  const financialsHidden = hidesFinancials(roles);
  const [faults, setFaults] = useState<any[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const canDecide = hasRole('admin', 'owner');
  const canManage = hasRole('admin', 'owner', 'mechanic');
  const canAdd = canManage && !!bikeStatus && ADD_STAGES.includes(bikeStatus);
  // null = closed, 'new' = adding, otherwise the issue being edited.
  const [editing, setEditing] = useState<any | 'new' | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const { mark, isDemo } = useWalkthrough();

  const openForm = (fault?: any) => {
    setForm(fault ? {
      title: fault.title ?? '', component: fault.component ?? '', description: fault.description ?? '',
      parts_cost: !financialsHidden && Number(fault.parts_cost) ? String(fault.parts_cost) : '', labour_cost: !financialsHidden && Number(fault.labour_cost) ? String(fault.labour_cost) : '',
    } : EMPTY_FORM);
    setEditing(fault ?? 'new');
  };

  const callManual = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('inspection-fault-manual', { body });
    if (error || (data as any)?.error) throw new Error(await functionErrorMessage(error, data));
  };

  const saveForm = async () => {
    if (!form.title.trim()) { toast({ title: 'Give the issue a title', variant: 'destructive' }); return; }
    setSaving(true);
    try {
      const fields = {
        title: form.title, component: form.component || null, description: form.description || null,
        ...(!financialsHidden ? { parts_cost: form.parts_cost || 0, labour_cost: form.labour_cost || 0 } : {}),
      };
      await callManual(editing === 'new' ? { action: 'add', bike_id: bikeId, ...fields } : { action: 'update', fault_row_id: editing.id, ...fields });
      toast({ title: editing === 'new' ? 'Issue added' : 'Issue updated' });
      setEditing(null);
      await load();
      onUpdate?.();
    } catch (e: any) {
      toast({ title: 'Could not save the issue', description: e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (fault: any) => {
    setBusy(fault.id);
    try {
      await callManual({ action: 'remove', fault_row_id: fault.id });
      toast({ title: 'Issue removed' });
      await load();
      onUpdate?.();
    } catch (e: any) {
      toast({ title: 'Could not remove the issue', description: e.message, variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('inspection_faults')
      .select(financialsHidden
        ? 'id, inspection_id, bike_id, external_fault_id, title, component, description, status, decision_note, repaired_at, created_at'
        : '*')
      .eq('bike_id', bikeId)
      .order('created_at');
    setFaults(data || []);
  }, [bikeId, financialsHidden]);

  useEffect(() => { load(); }, [load]);

  const decide = async (fault: any, decision: 'approved' | 'declined') => {
    setBusy(fault.id);
    try {
      const { data, error } = await supabase.functions.invoke('inspectabike-decision', {
        body: { fault_row_id: fault.id, decision, note: notes[fault.id] || undefined },
      });
      if (error || (data as any)?.error) throw new Error(await functionErrorMessage(error, data));
      toast({
        title: decision === 'approved' ? 'Fault approved' : 'Fault declined',
        description: decision === 'approved'
          ? 'Parts and labour costs added to this bike.'
          : 'No work will be carried out for this fault.',
      });
      await load();
      onUpdate?.();
    } catch (e: any) {
      toast({ title: 'Could not send decision', description: e.message, variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const undo = async (fault: any) => {
    setBusy(fault.id);
    try {
      const { data, error } = await supabase.functions.invoke('inspectabike-undo-decision', {
        body: { fault_row_id: fault.id },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast({
        title: 'Decision undone',
        description: 'The fault is back to awaiting approval and any costs added were removed.',
      });
      await load();
      onUpdate?.();
    } catch (e: any) {
      toast({ title: 'Could not undo decision', description: e.message, variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  if (faults.length === 0 && !canAdd) return null;

  const totalApproved = faults
    .filter((f) => f.status === 'approved' || f.status === 'awaiting_part' || f.status === 'repaired')
    .reduce((sum, f) => sum + Number(f.parts_cost || 0) + Number(f.labour_cost || 0), 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5" />
          Inspection faults
          <Badge variant="secondary" className="ml-auto">{faults.length}</Badge>
          {canAdd && (
            <Button size="sm" variant="outline" data-tour={mark(bikeId, 'add-issue')} onClick={() => openForm()}>
              <Plus className="h-4 w-4 mr-1" />Add issue
            </Button>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {faults.length === 0 && (
          <p className="text-sm text-muted-foreground">No issues recorded. Add anything that needs repairing before sale.</p>
        )}
        {faults.map((f) => (
          <div key={f.id} className="rounded-md border p-3 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium break-words">{f.title}</p>
                {f.component && <p className="text-xs text-muted-foreground">{f.component}</p>}
                {isManualFault(f) && <p className="text-xs text-muted-foreground">Added by hand</p>}
              </div>
              <Badge variant={STATUS_VARIANT[f.status] || 'secondary'}>
                {STATUS_LABEL[f.status] || f.status}
              </Badge>
            </div>

            {f.description && (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{f.description}</p>
            )}

            {!financialsHidden && <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>Parts: <strong>{fmt(f.parts_cost)}</strong></span>
              <span>Labour: <strong>{fmt(f.labour_cost)}</strong></span>
              <span>Total: <strong>{fmt(Number(f.parts_cost || 0) + Number(f.labour_cost || 0))}</strong></span>
            </div>}

            {f.decision_note && (
              <p className="text-xs text-muted-foreground">Note: {f.decision_note}</p>
            )}

            {f.status === 'repaired' && f.repaired_at && (
              <p className="text-xs text-muted-foreground">
                Repair completed {new Date(f.repaired_at).toLocaleString()}
              </p>
            )}

            {canManage && canEditManualFault(f) && (
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" disabled={busy === f.id} onClick={() => openForm(f)}>
                  <Pencil className="h-4 w-4 mr-1" />Edit
                </Button>
                <Button size="sm" variant="ghost" disabled={busy === f.id} onClick={() => remove(f)}>
                  <Trash2 className="h-4 w-4 mr-1" />Remove
                </Button>
              </div>
            )}

            {canDecide && f.status === 'reported' && (
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  placeholder="Optional note"
                  value={notes[f.id] || ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [f.id]: e.target.value }))}
                />
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy === f.id} data-tour={mark(bikeId, 'approve-fault')} onClick={() => decide(f, 'approved')}>
                    <Check className="h-4 w-4 mr-1" />Approve
                  </Button>
                  <Button size="sm" variant="outline" disabled={busy === f.id} onClick={() => decide(f, 'declined')}>
                    <X className="h-4 w-4 mr-1" />Decline
                  </Button>
                </div>
              </div>
            )}

            {canDecide && ['approved', 'declined', 'awaiting_part'].includes(f.status) && (
              <Button size="sm" variant="ghost" disabled={busy === f.id} onClick={() => undo(f)}>
                <Undo2 className="h-4 w-4 mr-1" />Undo decision
              </Button>
            )}
          </div>
        ))}

        {!financialsHidden && faults.length > 0 && (
          <p className="text-sm">
            Approved work total: <strong>{fmt(totalApproved)}</strong>
          </p>
        )}
      </CardContent>

      <Dialog open={editing !== null} onOpenChange={(o) => { if (!o && !saving) setEditing(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Add issue' : 'Edit issue'}</DialogTitle>
            <DialogDescription>{financialsHidden ? 'Describe what needs repairing. A manager approves or declines it.' : 'Describe what needs repairing and what it will cost. A manager approves or declines it.'}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {editing === 'new' && isDemo(bikeId) && (
              <Button type="button" variant="outline" size="sm" data-tour={form.title.trim() ? undefined : 'use-sample-issue'}
                onClick={() => setForm({ title: DEMO_SAMPLE.fault.title, component: DEMO_SAMPLE.fault.component, description: DEMO_SAMPLE.fault.description,
                  parts_cost: financialsHidden ? '' : String(DEMO_SAMPLE.fault.parts_cost), labour_cost: financialsHidden ? '' : String(DEMO_SAMPLE.fault.labour_cost) })}>
                Use sample issue
              </Button>
            )}
            <div className="space-y-1">
              <Label htmlFor="fault-title">Issue</Label>
              <Input id="fault-title" maxLength={200} placeholder="e.g. Worn chain" value={form.title} onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fault-component">Part of the bike (optional)</Label>
              <Input id="fault-component" maxLength={120} placeholder="e.g. Drivetrain" value={form.component} onChange={(e) => setForm((s) => ({ ...s, component: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fault-description">Details (optional)</Label>
              <Textarea id="fault-description" rows={3} maxLength={2000} value={form.description} onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))} />
            </div>
            {!financialsHidden && <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="fault-parts">Parts cost (£)</Label>
                <Input id="fault-parts" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={form.parts_cost} onChange={(e) => setForm((s) => ({ ...s, parts_cost: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fault-labour">Labour cost (£)</Label>
                <Input id="fault-labour" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={form.labour_cost} onChange={(e) => setForm((s) => ({ ...s, labour_cost: e.target.value }))} />
              </div>
            </div>}
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={saving} data-tour={form.title.trim() ? mark(bikeId, 'save-issue') : undefined} onClick={saveForm}>{editing === 'new' ? 'Add issue' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
