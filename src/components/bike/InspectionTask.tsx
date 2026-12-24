import { useState, useEffect } from 'react';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { ClipboardCheck, ExternalLink, Save, CheckCircle, Send, RefreshCw, Pencil } from 'lucide-react';
import InspectionFaults from './InspectionFaults';
import EditInspectABikeLinkDialog from './EditInspectABikeLinkDialog';
import { functionErrorMessage, functionFieldIssues, inspectionOpenUrl } from '@/services/inspectabike';
import MissingBikeInfoDialog, { FieldIssue } from './MissingBikeInfoDialog';
import { useInspectABikeLinked } from '@/hooks/useInspectABikeLinked';
import { loadGuidedPhotoProgress } from '@/lib/photoGuide';


interface InspectionTaskProps {
  bike: any;
  onUpdate: () => void;
}

const isValidUrl = (value: string) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export default function InspectionTask({ bike, onUpdate }: InspectionTaskProps) {
  const { mark } = useWalkthrough();
  const { profile, hasRole } = useAuth();
  const [inspection, setInspection] = useState<any>(null);
  const [reportUrl, setReportUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [hasIssues, setHasIssues] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [editLinkOpen, setEditLinkOpen] = useState(false);
  const [fieldIssues, setFieldIssues] = useState<FieldIssue[] | null>(null);

  const canEdit = hasRole('admin', 'mechanic');
  const canEditLink = hasRole('admin', 'owner');
  // Dealerships without InspectABike inspect by hand; a bike already linked keeps its InspectABike details.
  const linked = useInspectABikeLinked();

  useEffect(() => {
    loadInspection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bike.id]);

  const applyRecord = (record: any) => {
    setInspection(record);
    setReportUrl(record?.report_url || '');
    setNotes(record?.notes || '');
    setHasIssues(!!record?.has_issues);
  };

  const loadInspection = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('inspections')
        .select('*')
        .eq('bike_id', bike.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        applyRecord(data);
      } else if (canEdit && bike.status === 'inspection') {
        const { data: created, error: createError } = await supabase
          .from('inspections')
          .insert({
            bike_id: bike.id,
            inspected_by: profile?.id ?? null,
            status: 'in_progress',
          })
          .select()
          .single();
        if (createError) throw createError;
        applyRecord(created);
      } else {
        setInspection(null);
      }
    } catch (error: any) {
      console.error('Error loading inspection:', error);
      toast({
        title: 'Error',
        description: error.message || 'Failed to load inspection record',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  /** After an issue is added or removed: pick up the saved record without discarding notes being typed. */
  const refreshAfterIssueChange = async () => {
    const { data } = await supabase.from('inspections').select('*').eq('bike_id', bike.id)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (data) { setInspection(data); setHasIssues(!!data.has_issues); }
  };

  const callFunction = async (name: string, successTitle: string, successDescription: string) => {
    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke(name, { body: { bike_id: bike.id } });
      if (error || (data as any)?.error) {
        const issues = name === 'inspectabike-create' ? await functionFieldIssues(error, data) : null;
        if (issues) { setFieldIssues(issues); return; }
        throw new Error(await functionErrorMessage(error, data));
      }
      await loadInspection();
      onUpdate();
      toast({ title: successTitle, description: successDescription });
      if ((data as any)?.warning) toast({ title: 'Check InspectABike', description: (data as any).warning, variant: 'destructive' });
    } catch (e: any) {
      toast({ title: 'InspectABike error', description: e.message, variant: 'destructive' });
    } finally {
      setSyncing(false);
    }
  };

  const sendToInspectABike = () =>
    callFunction('inspectabike-create', 'Sent to InspectABike', 'The inspection has been created and linked.');

  const refreshFromInspectABike = () =>
    callFunction('inspectabike-sync', 'Results updated', 'Latest inspection results pulled in.');


  const handleSave = async () => {
    if (!inspection) return;
    if (reportUrl && !isValidUrl(reportUrl)) {
      toast({
        title: 'Invalid URL',
        description: 'Enter a full http(s) link to the inspection report',
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('inspections')
        .update({
          report_url: reportUrl || null,
          notes: notes || null,
          has_issues: hasIssues,
          inspected_by: inspection.inspected_by ?? profile?.id ?? null,
        })
        .eq('id', inspection.id)
        .select()
        .single();

      if (error) throw error;
      applyRecord(data);
      toast({ title: 'Saved', description: 'Inspection record updated' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    if (!inspection) return;
    if (reportUrl && !isValidUrl(reportUrl)) {
      toast({
        title: 'Invalid URL',
        description: 'Enter a full http(s) link to the inspection report',
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    try {
      // Recorded issues decide the next stage, whatever the tick box says.
      const { data: faultRows, error: faultsError } = await supabase
        .from('inspection_faults').select('status').eq('bike_id', bike.id);
      if (faultsError) throw faultsError;
      const statuses = (faultRows ?? []).map((f) => f.status);
      const undecided = statuses.includes('reported');
      const inRepair = statuses.some((s) => s === 'approved' || s === 'awaiting_part');
      const issuesFound = hasIssues || statuses.length > 0;
      const needsApproval = undecided || (hasIssues && statuses.length === 0);
      const photosComplete = !needsApproval && !inRepair
        ? !!(await loadGuidedPhotoProgress([bike.id])).get(bike.id)?.complete
        : false;
      const nextStatus = needsApproval ? 'pending_approval'
        : inRepair ? 'repair'
        : photosComplete ? 'ready' : 'photos';

      const { data, error } = await supabase
        .from('inspections')
        .update({
          report_url: reportUrl || null,
          notes: notes || null,
          has_issues: issuesFound,
          status: 'completed',
          completed_at: new Date().toISOString(),
          inspected_by: inspection.inspected_by ?? profile?.id ?? null,
        })
        .eq('id', inspection.id)
        .select()
        .single();

      if (error) throw error;

      const { error: bikeError } = await supabase
        .from('bikes')
        .update({ status: nextStatus as any })
        .eq('id', bike.id);

      if (bikeError) throw bikeError;

      applyRecord(data);
      toast({
        title: 'Inspection complete',
        description: nextStatus === 'pending_approval' ? 'Issues flagged — bike moved to Awaiting Approval'
          : nextStatus === 'repair' ? 'Approved repairs outstanding — bike moved to Repair'
          : nextStatus === 'ready' ? 'No issues — bike moved to Ready for Sale'
          : 'No issues — bike moved to Photos',
      });
      onUpdate();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">Loading inspection...</CardContent>
      </Card>
    );
  }

  // No inspection record yet (e.g. an owner, or a bike past the Inspection stage):
  // issues can still be added by hand, which creates the record.
  if (!inspection) {
    return <InspectionFaults bikeId={bike.id} bikeStatus={bike.status} onUpdate={() => { void loadInspection(); onUpdate(); }} />;
  }

  const completed = inspection.status === 'completed';
  const readOnly = completed || !canEdit;
  const showIab = linked !== false || !!inspection.external_inspection_id || !!inspection.report_url;

  return (
    <>
    {fieldIssues && (
      <MissingBikeInfoDialog
        open={!!fieldIssues}
        onOpenChange={(o) => { if (!o) setFieldIssues(null); }}
        bikeId={bike.id}
        issues={fieldIssues}
        onSaved={() => { setFieldIssues(null); onUpdate(); return sendToInspectABike(); }}
      />
    )}
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            Inspection
          </span>
          {completed ? (
            <Badge variant={inspection.has_issues ? 'destructive' : 'default'}>
              {inspection.has_issues ? 'Completed — issues found' : 'Completed — no issues'}
            </Badge>
          ) : (
            <Badge variant="secondary">In progress</Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {showIab && <div className="rounded-md border p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">InspectABike</p>
            {inspection.external_inspection_id ? (
              <Badge variant="secondary">Sent</Badge>
            ) : (
              <Badge variant="outline">Not sent</Badge>
            )}
          </div>

          {(inspection.overall_grade != null || inspection.inspector_name || inspection.stolen_status) && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {inspection.overall_grade != null && <span>Grade: <strong>{inspection.overall_grade}/5</strong></span>}
              {inspection.inspector_name && <span>Inspector: <strong>{inspection.inspector_name}</strong></span>}
              {inspection.stolen_status && <span>Stolen check: <strong>{inspection.stolen_status}</strong></span>}
            </div>
          )}

          {inspection.report_url && inspectionOpenUrl(inspection) && (
            <a
              href={inspectionOpenUrl(inspection)!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-primary underline break-all"
            >
              <ExternalLink className="h-4 w-4" />
              {String(inspection.status).toLowerCase() === 'completed' ? 'Open inspection report' : 'Continue inspection'}
            </a>
          )}

          {canEdit && (
            <div className="flex flex-col sm:flex-row gap-2">
              {!inspection.external_inspection_id && (
                <Button variant="outline" className="flex-1" disabled={syncing} onClick={sendToInspectABike}>
                  <Send className="h-4 w-4 mr-2" />
                  Send to InspectABike
                </Button>
              )}
              {inspection.external_inspection_id && (
                <Button variant="outline" className="flex-1" disabled={syncing} onClick={refreshFromInspectABike}>
                  <RefreshCw className={`h-4 w-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
                  Refresh results
                </Button>
              )}
            </div>
          )}

          {canEditLink && (
            <Button variant="ghost" size="sm" onClick={() => setEditLinkOpen(true)}>
              <Pencil className="h-4 w-4 mr-2" />
              Edit link
            </Button>
          )}

          {inspection.synced_at && (
            <p className="text-xs text-muted-foreground">
              Last synced {new Date(inspection.synced_at).toLocaleString()}
            </p>
          )}
        </div>}


        {showIab && <div className="space-y-2">
          <Label htmlFor="inspection-url">Inspection report URL</Label>
          {readOnly ? (
            inspection.report_url ? (
              <a
                href={inspectionOpenUrl(inspection) ?? inspection.report_url}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-sm text-primary underline break-all"
              >
                {inspectionOpenUrl(inspection) ?? inspection.report_url}
              </a>
            ) : (
              <p className="text-sm text-muted-foreground">No report link recorded</p>
            )
          ) : (
            <Input
              id="inspection-url"
              type="url"
              placeholder="https://www.inspectabike.com/report/..."
              value={reportUrl}
              onChange={(e) => setReportUrl(e.target.value)}
            />
          )}
        </div>}

        <div className="space-y-2">
          <Label htmlFor="inspection-notes">Notes</Label>
          {readOnly ? (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">
              {inspection.notes || 'No notes recorded'}
            </p>
          ) : (
            <Textarea
              id="inspection-notes"
              placeholder="Findings, faults, recommended work..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
            />
          )}
        </div>

        {!readOnly && (
          <>
            <Separator />
            <div className="flex items-start gap-3">
              <Checkbox
                id="inspection-issues"
                checked={hasIssues}
                onCheckedChange={(checked) => setHasIssues(checked === true)}
              />
              <div className="space-y-1">
                <Label htmlFor="inspection-issues" className="cursor-pointer">
                  Issues found — needs approval
                </Label>
                <p className="text-xs text-muted-foreground">
                  {hasIssues
                    ? 'Completing will move this bike to Awaiting Approval.'
                    : 'Completing will move this bike to Ready for Sale.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <Button variant="outline" onClick={handleSave} disabled={saving} className="flex-1">
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
              <Button onClick={handleComplete} disabled={saving} className="flex-1" data-tour={mark(bike.id, 'complete-inspection')}>
                <CheckCircle className="h-4 w-4 mr-2" />
                Complete inspection
              </Button>
            </div>
          </>
        )}

        {completed && inspection.completed_at && (
          <p className="text-xs text-muted-foreground">
            Completed {new Date(inspection.completed_at).toLocaleString()}
          </p>
        )}
      </CardContent>
    </Card>
    <InspectionFaults bikeId={bike.id} bikeStatus={bike.status} onUpdate={() => { void refreshAfterIssueChange(); onUpdate(); }} />
    {canEditLink && showIab && (
      <EditInspectABikeLinkDialog
        open={editLinkOpen}
        onOpenChange={setEditLinkOpen}
        bikeId={bike.id}
        inspection={inspection}
        onSaved={() => { loadInspection(); onUpdate(); }}
      />
    )}
    </>
  );
}
