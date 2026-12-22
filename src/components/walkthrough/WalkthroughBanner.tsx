import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { MANDATORY_STEPS, STEP_TITLES } from '@/lib/walkthroughRules';
import { stageSpots } from '@/lib/walkthroughContent';
import { toast } from 'sonner';

/** Shown on every page until the walkthrough is finished. */
export default function WalkthroughBanner() {
  const { state, facts, save, setMinimised, setTip } = useWalkthrough();
  const navigate = useNavigate();
  const location = useLocation();
  if (!state.active || !state.stage) return null;
  const spot = stageSpots(state.stage, { demo: facts.demoBike?.id, partExchange: facts.partExchangeBikeId, demoStatus: facts.demoBike?.status })[0];
  const here = location.pathname === spot.route.split('?')[0];
  const close = async () => {
    const error = await save('finish');
    if (error) toast.error(error);
  };
  return (
    <div role="status" data-testid="walkthrough-banner" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-secondary px-4 py-2 text-sm md:px-6">
      <span className="font-semibold">{state.mode === 'replay' ? 'Walkthrough' : 'Continue setup'}</span>
      <span className="min-w-0 flex-1 text-muted-foreground">
        {state.mandatoryDone ? 'All eight steps done' : `Step ${state.step} of ${MANDATORY_STEPS}: ${STEP_TITLES[state.step - 1]}`}
      </span>
      {!here && (
        <Button size="sm" onClick={() => { setTip(null); setMinimised(false); navigate(spot.route); }}>
          {state.mode === 'replay' ? 'Continue' : 'Continue setup'}
        </Button>
      )}
      {/* A first walkthrough cannot be closed until all eight steps are done. */}
      {state.canDismiss && state.mode === 'replay' && <Button size="sm" variant="outline" onClick={close}>Close walkthrough</Button>}
    </div>
  );
}
