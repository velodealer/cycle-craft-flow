import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, FieldLabel, PageHeader, Panel, QueueRow } from '@/components/velo/PageShell';
import { bikeRef } from '@/lib/bikeReference';
import { toast } from 'sonner';
import {
  TASK_LABELS, TASK_TYPES, TASK_VERBS, formatHours, hoursToMinutes, summariseHours, type TaskType,
} from '@/lib/staffHours';

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  shift_minutes: number | null;
  deleted_at?: string | null;
}

interface Entry {
  id: string;
  profile_id: string;
  bike_id: string | null;
  task_type: TaskType;
  label: string | null;
  book_minutes: number;
  completed_at: string;
  adjust_reason: string | null;
  bikes: { id: string; make: string; model: string; reference: string | null } | null;
}

const localISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayISO = () => localISO(new Date());
const formatTime = (value: string) =>
  new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const formatDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });

function rangeFor(date: string, view: 'day' | 'week') {
  const start = new Date(`${date}T00:00:00`);
  if (view === 'week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + (view === 'week' ? 7 : 1));
  const days: string[] = [];
  for (const d = new Date(start); d < end; d.setDate(d.getDate() + 1)) days.push(localISO(d));
  return { from: start.toISOString(), to: end.toISOString(), days };
}

export default function StaffActivityPage() {
  const { profile, hasRole } = useAuth();
  const navigate = useNavigate();
  const canSeeEveryone = hasRole('admin', 'owner');

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [personId, setPersonId] = useState<string>('');
  const [date, setDate] = useState<string>(todayISO());
  const [view, setView] = useState<'day' | 'week'>('day');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [shiftDraft, setShiftDraft] = useState('');
  const [editing, setEditing] = useState<Entry | null>(null);
  const [editHours, setEditHours] = useState('');
  const [editPerson, setEditPerson] = useState('');
  const [editReason, setEditReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    (async () => {
      let query = supabase.from('profiles').select('id, name, email, role, shift_minutes, deleted_at').order('name');
      if (!canSeeEveryone) query = query.eq('id', profile.id);
      const { data } = await query;
      const list = (data as StaffMember[]) ?? [];
      setStaff(list);
      setPersonId((current) => current || profile.id || list[0]?.id || '');
    })();
  }, [canSeeEveryone, profile]);

  const person = useMemo(() => staff.find((s) => s.id === personId), [staff, personId]);
  useEffect(() => {
    setShiftDraft(person?.shift_minutes != null ? String(person.shift_minutes / 60) : '');
  }, [person]);

  const range = useMemo(() => rangeFor(date, view), [date, view]);

  const load = useCallback(async () => {
    if (!personId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('task_time_entries')
      .select('id, profile_id, bike_id, task_type, label, book_minutes, completed_at, adjust_reason, bikes(id, make, model, reference)')
      .eq('profile_id', personId)
      .gte('completed_at', range.from)
      .lt('completed_at', range.to)
      .order('completed_at');
    if (error) toast.error(`Could not load hours: ${error.message}`);
    setEntries((data as unknown as Entry[]) ?? []);
    setLoading(false);
  }, [personId, range]);

  useEffect(() => { load(); }, [load]);

  const shiftPerPeriod = person?.shift_minutes != null
    ? person.shift_minutes * (view === 'week' ? 5 : 1)
    : null;
  const summary = summariseHours(entries, shiftPerPeriod);

  const saveShift = async () => {
    if (!person) return;
    const minutes = hoursToMinutes(shiftDraft);
    if (shiftDraft.trim() !== '' && (minutes === null || minutes > 1440)) { toast.error('Shift must be between 0 and 24 hours'); return; }
    if (minutes === person.shift_minutes) return;
    const { error } = await supabase.from('profiles').update({ shift_minutes: minutes }).eq('id', person.id);
    if (error) { toast.error(`Could not save shift: ${error.message}`); return; }
    setStaff((list) => list.map((s) => (s.id === person.id ? { ...s, shift_minutes: minutes } : s)));
    toast.success('Shift length saved');
  };

  const openEdit = (entry: Entry) => {
    setEditing(entry);
    setEditHours(String(entry.book_minutes / 60));
    setEditPerson(entry.profile_id);
    setEditReason('');
  };

  const [declining, setDeclining] = useState<Entry | null>(null);
  const [declineReason, setDeclineReason] = useState('');

  const saveEdit = async () => {
    if (!editing) return;
    const minutes = hoursToMinutes(editHours);
    if (minutes === null) { toast.error('Book time must be between 0 and 48 hours'); return; }
    if (!editReason.trim()) { toast.error('Give a reason for the correction'); return; }
    setSaving(true);
    const { error } = await supabase.from('task_time_entries').update({
      book_minutes: minutes,
      profile_id: editPerson,
      adjust_reason: editReason.trim(),
      adjusted_by: profile?.id ?? null,
      source: 'adjusted',
    }).eq('id', editing.id);
    setSaving(false);
    if (error) { toast.error(`Could not save: ${error.message}`); return; }
    toast.success('Time corrected');
    setEditing(null);
    load();
  };

  const declineEntry = async () => {
    if (!declining) return;
    if (!declineReason.trim()) { toast.error('Give a reason for declining'); return; }
    setSaving(true);
    const { error } = await supabase.from('task_time_entries').update({
      book_minutes: 0,
      adjust_reason: `Declined: ${declineReason.trim()}`,
      adjusted_by: profile?.id ?? null,
      source: 'adjusted',
    }).eq('id', declining.id);
    setSaving(false);
    if (error) { toast.error(`Could not decline: ${error.message}`); return; }
    toast.success('Task declined — no time credited');
    setDeclining(null);
    load();
  };

  const entryText = (e: Entry) => {
    const bike = e.bikes ? bikeRef(e.bikes) : 'a bike';
    if (e.task_type === 'cleaning' && e.label) return `${e.label} — ${bike}`;
    return e.task_type === 'repair'
      ? `${e.label ?? 'Repair'} — ${bike}`
      : `${TASK_VERBS[e.task_type] ?? TASK_LABELS[e.task_type]} ${bike}`;
  };

  const byDay = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const day of range.days) map.set(day, []);
    for (const e of entries) map.get(localISO(new Date(e.completed_at)))?.push(e);
    return map;
  }, [entries, range]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff activity"
        description="Tasks each person finished and the book time credited for them."
        actions={
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <FieldLabel>Person</FieldLabel>
              <Select value={personId} onValueChange={setPersonId} disabled={!canSeeEveryone}>
                <SelectTrigger className="w-56" aria-label="Person">
                  <SelectValue placeholder="Choose a person" />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name} — {member.deleted_at ? 'former staff' : member.role}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <FieldLabel>Date</FieldLabel>
              <Input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
            </div>
            <Tabs value={view} onValueChange={(v) => setView(v as 'day' | 'week')}>
              <TabsList>
                <TabsTrigger value="day">Day</TabsTrigger>
                <TabsTrigger value="week">Week</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Panel title="Booked hours">
          <p className="text-2xl font-semibold text-foreground" data-testid="total-hours">{formatHours(summary.totalMinutes)}</p>
        </Panel>
        <Panel title={view === 'week' ? 'Shift (5 days)' : 'Shift'}>
          <p className="text-2xl font-semibold text-foreground">
            {shiftPerPeriod != null ? formatHours(shiftPerPeriod) : '—'}
          </p>
          {summary.shiftPercent != null && (
            <p className="text-xs text-muted-foreground">{summary.shiftPercent}% of shift booked</p>
          )}
        </Panel>
        <Panel title="Tasks">
          <p className="text-2xl font-semibold text-foreground">{entries.length}</p>
        </Panel>
        <Panel title="Bikes worked on">
          <p className="text-2xl font-semibold text-foreground">{summary.bikes}</p>
        </Panel>
      </div>

      <Panel title="By task" bodyClassName="p-0">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {TASK_TYPES.map((t) => (
            <div key={t} className="border-b border-r border-border p-3">
              <p className="text-xs text-muted-foreground">{TASK_LABELS[t]}</p>
              <p className="font-medium text-foreground">{formatHours(summary.byTask[t])}</p>
            </div>
          ))}
        </div>
      </Panel>

      {canSeeEveryone && person && (
        <Panel title="Shift length" hint="Used to compare booked hours with the hours they work each day.">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label htmlFor="shift-hours">Hours per day</Label>
              <Input id="shift-hours" type="number" min={0} max={24} step={0.25} className="w-32"
                value={shiftDraft} onChange={(e) => setShiftDraft(e.target.value)} placeholder="e.g. 8" />
            </div>
            <Button variant="outline" onClick={saveShift}>Save shift</Button>
          </div>
        </Panel>
      )}

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
        </div>
      ) : (
        [...byDay.entries()].map(([day, list]) => {
          const daySummary = summariseHours(list, person?.shift_minutes);
          return (
            <Panel key={day} title={formatDay(day)}
              hint={`${formatHours(daySummary.totalMinutes)} booked${daySummary.shiftPercent != null ? ` · ${daySummary.shiftPercent}% of shift` : ''}`}
              bodyClassName="p-0">
              {list.length === 0 ? (
                <EmptyState fact="No tasks finished on this day." fix="Tasks appear here when a bike moves on from a stage or a repair is marked done." />
              ) : list.map((e) => (
                <QueueRow key={e.id}>
                  <span className="id-text w-14 shrink-0 text-sm text-muted-foreground">{formatTime(e.completed_at)}</span>
                  <span className="min-w-0 flex-1 text-sm text-foreground">
                    {e.bike_id ? (
                      <button type="button" className="text-left hover:underline" onClick={() => navigate(`/bikes/${e.bike_id}`)}>{entryText(e)}</button>
                    ) : entryText(e)}
                    {e.adjust_reason && <span className="block text-xs text-muted-foreground">{e.adjust_reason.startsWith('Declined:') ? e.adjust_reason : `Corrected: ${e.adjust_reason}`}</span>}
                  </span>
                  <span className="shrink-0 text-sm font-medium text-foreground">{formatHours(e.book_minutes)}</span>
                  {canSeeEveryone && (
                    <div className="flex shrink-0 flex-wrap justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(e)}>Correct</Button>
                      {!e.adjust_reason?.startsWith('Declined:') && (
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { setDeclining(e); setDeclineReason(''); }}>Decline</Button>
                      )}
                    </div>
                  )}
                </QueueRow>
              ))}
            </Panel>
          );
        })
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Correct time</DialogTitle>
            <DialogDescription>{editing ? entryText(editing) : ''}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="edit-hours">Book time (hours)</Label>
              <Input id="edit-hours" type="number" min={0} max={48} step={0.25} value={editHours} onChange={(e) => setEditHours(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Credited to</Label>
              <Select value={editPerson} onValueChange={setEditPerson}>
                <SelectTrigger aria-label="Credited to"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {staff.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}{m.deleted_at ? ' (former staff)' : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-reason">Reason</Label>
              <Textarea id="edit-reason" value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="e.g. Repair took longer, Alam did the cleaning" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={saving}>{saving ? 'Saving…' : 'Save correction'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!declining} onOpenChange={(o) => !o && setDeclining(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline task</DialogTitle>
            <DialogDescription>No time will be credited for this task. It stays listed as declined.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="decline-reason" className="text-sm font-medium">Reason</label>
            <Textarea id="decline-reason" value={declineReason} onChange={(e) => setDeclineReason(e.target.value)} placeholder="e.g. Bike came in clean, no cleaning done" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeclining(null)}>Cancel</Button>
            <Button variant="destructive" onClick={declineEntry} disabled={saving}>Decline task</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
