import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { RefreshCw } from 'lucide-react';

interface Summary {
  processed: number;
  linked: number;
  faults_updated: number;
  jobs_created: number;
  jobs_completed: number;
  not_found: string[];
  missing_remotely: string[];
  failed: { reference: string; error: string }[];
  total: number;
}

const empty: Summary = {
  processed: 0, linked: 0, faults_updated: 0, jobs_created: 0, jobs_completed: 0,
  not_found: [], missing_remotely: [], failed: [], total: 0,
};

export default function InspectABikeBackfill() {
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);

  const run = async () => {
    setRunning(true);
    setSummary({ ...empty });
    let offset = 0;
    const totals: Summary = { ...empty, not_found: [], missing_remotely: [], failed: [] };

    try {
      // Loop through in small batches so a big run never times out.
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { data, error } = await supabase.functions.invoke('inspectabike-backfill', {
          body: { offset, limit: 8 },
        });
        if (error) throw error;
        if ((data as any)?.error) throw new Error((data as any).error);

        const batch = data as any;
        totals.processed += batch.processed || 0;
        totals.linked += batch.linked || 0;
        totals.faults_updated += batch.faults_updated || 0;
        totals.jobs_created += batch.jobs_created || 0;
        totals.jobs_completed += batch.jobs_completed || 0;
        totals.not_found.push(...(batch.not_found || []));
        totals.missing_remotely.push(...(batch.missing_remotely || []));
        totals.failed.push(...(batch.failed || []));
        totals.total = batch.total || totals.processed;
        setSummary({ ...totals, not_found: [...totals.not_found], missing_remotely: [...totals.missing_remotely], failed: [...totals.failed] });

        if (batch.done) break;
        offset = batch.next_offset;
      }

      toast({
        title: 'Resync complete',
        description: `${totals.faults_updated} issues updated, ${totals.jobs_created} jobs created, ${totals.jobs_completed} jobs completed.`,
      });
    } catch (e: any) {
      toast({ title: 'Resync failed', description: e.message, variant: 'destructive' });
    } finally {
      setRunning(false);
    }
  };

  const pct = summary && summary.total ? Math.round((summary.processed / summary.total) * 100) : 0;

  return (
    <div className="space-y-4 border-t pt-4">
      <div>
        <p className="font-medium">Resync all inspections</p>
        <p className="text-sm text-muted-foreground">
          Refreshes inspections, issues and workshop jobs from InspectABike for every bike that hasn't been sold.
          Safe to run more than once.
        </p>
      </div>
      <div className="space-y-4">
        <Button variant="outline" onClick={run} disabled={running}>
          <RefreshCw className={`h-4 w-4 mr-2 ${running ? 'animate-spin' : ''}`} />
          {running ? 'Resyncing…' : 'Resync all inspections'}
        </Button>

        {summary && (
          <div className="space-y-3">
            {summary.total > 0 && <Progress value={pct} />}
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>Bikes checked: <strong>{summary.processed}</strong>{summary.total ? ` / ${summary.total}` : ''}</div>
              <div>Issues updated: <strong>{summary.faults_updated}</strong></div>
              <div>Jobs created: <strong>{summary.jobs_created}</strong></div>
              <div>Jobs completed: <strong>{summary.jobs_completed}</strong></div>
            </div>

            {summary.not_found.length > 0 && (
              <div className="text-sm">
                <p className="font-medium">Not found in InspectABike ({summary.not_found.length})</p>
                <p className="text-muted-foreground break-words">{summary.not_found.join(', ')}</p>
              </div>
            )}

            {summary.missing_remotely.length > 0 && (
              <div className="text-sm">
                <p className="font-medium">No longer in InspectABike ({summary.missing_remotely.length})</p>
                <p className="text-muted-foreground break-words">{summary.missing_remotely.join(', ')}</p>
              </div>
            )}

            {summary.failed.length > 0 && (
              <div className="text-sm">
                <p className="font-medium text-destructive">Failed ({summary.failed.length})</p>
                <ul className="text-muted-foreground space-y-1">
                  {summary.failed.map((f, i) => (
                    <li key={i} className="break-words">{f.reference}: {f.error}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
