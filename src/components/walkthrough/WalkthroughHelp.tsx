import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Check } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { OPTIONAL_STEPS } from '@/lib/walkthroughContent';
import { RemoveDemoButton } from './DemoBikePanel';
import { toast } from 'sonner';

/** Help page: the optional "Learn more" list, Replay walkthrough and Remove demo bike. */
export default function WalkthroughHelp() {
  const { hasRole } = useAuth();
  const { facts, state, save, setTip, setMinimised, removeDemo } = useWalkthrough();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const manager = hasRole('owner', 'admin');
  const flags = facts.setting?.walkthrough?.flags ?? {};
  const hasDemo = !!facts.demoBike || !!facts.partExchangeBikeId;
  // A first walkthrough still in progress is continued from the banner, not replayed.
  const firstRunning = state.active && state.mode === 'first';

  const replay = async () => {
    setBusy(true);
    if (hasDemo) {
      const removeError = await removeDemo();
      if (removeError) { setBusy(false); toast.error(removeError); return; }
    }
    const error = await save('start_replay');
    setBusy(false);
    if (error) { toast.error(error); return; }
    setTip(null);
    setMinimised(false);
    navigate('/bikes');
  };

  return (
    <Card id="learn-more" data-tour="learn-more">
      <CardHeader>
        <CardTitle>Learn more</CardTitle>
        <CardDescription>Optional next steps. Do them in any order, whenever you need them.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="divide-y divide-border">
          {OPTIONAL_STEPS.map((step) => {
            const skipped = flags[`optional_${step.id}`] === true;
            return (
              <li key={step.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{step.title}</p>
                  <p className="text-sm text-muted-foreground">{step.summary}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button size="sm" onClick={() => { setTip(step.spot); setMinimised(false); navigate(step.spot.route); }}>Show me</Button>
                  {manager && facts.setting?.walkthrough && (skipped
                    ? <span className="flex items-center gap-1 text-sm text-muted-foreground"><Check className="h-4 w-4" />Skipped for now</span>
                    : <Button size="sm" variant="ghost" onClick={async () => { const e = await save('flag', `optional_${step.id}`); if (e) toast.error(e); }}>Skip for now</Button>)}
                </div>
              </li>
            );
          })}
        </ul>
        {manager && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {!firstRunning && <Button variant="outline" disabled={busy} onClick={replay}>{busy ? 'Starting…' : 'Replay walkthrough'}</Button>}
            {hasDemo && (!state.active || state.canDismiss) && <RemoveDemoButton />}
            <p className="basis-full text-xs text-muted-foreground">
              Replay adds a demo bike next to your stock. It is labelled Demo, is never sent to connected services and stays out of your totals.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
