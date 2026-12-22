import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { MANDATORY_STEPS } from '@/lib/walkthroughRules';
import { stageSpots, type TourSpot } from '@/lib/walkthroughContent';
import { panelPosition, type Box } from '@/lib/walkthroughPlacement';
import { toast } from 'sonner';

const routeMatches = (pathname: string, route: string) => pathname === route.split('?')[0];

/** Finds the first highlight target that is really on screen and keeps its position current. */
function useTarget(targets: string[]) {
  const [box, setBox] = useState<Box | null>(null);
  const key = targets.join('|');
  useEffect(() => {
    let frame = 0;
    let last = '';
    let scrolledFor: Element | null = null;
    const tick = () => {
      let found: Element | null = null;
      for (const name of key.split('|').filter(Boolean)) {
        for (const el of Array.from(document.querySelectorAll(`[data-tour="${name}"]`))) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) { found = el; break; }
        }
        if (found) break;
      }
      if (found && found !== scrolledFor) {
        scrolledFor = found;
        const r = found.getBoundingClientRect();
        if (r.top < 70 || r.bottom > window.innerHeight - 10) found.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
      const r = found?.getBoundingClientRect();
      const next = r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
      const sig = next ? [next.left, next.top, next.width, next.height].map(Math.round).join(',') : '';
      if (sig !== last) { last = sig; setBox(next); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return box;
}

export default function WalkthroughOverlay() {
  const { state, facts, tip, setTip, minimised, setMinimised, save } = useWalkthrough();
  const location = useLocation();
  const navigate = useNavigate();
  const [slide, setSlide] = useState(0);
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelSize, setPanelSize] = useState({ width: 340, height: 180 });
  const [viewport, setViewport] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [dialogOpen, setDialogOpen] = useState(false);

  const spots = useMemo<TourSpot[]>(
    () => (tip ? [tip] : state.active && state.stage ? stageSpots(state.stage, { demo: facts.demoBike?.id, partExchange: facts.partExchangeBikeId, demoStatus: facts.demoBike?.status }) : []),
    [tip, state.active, state.stage, facts.demoBike?.id, facts.demoBike?.status, facts.partExchangeBikeId],
  );
  useEffect(() => { setSlide(0); }, [state.stage, tip]);
  const spot = spots[Math.min(slide, spots.length - 1)] ?? null;
  const onRoute = !!spot && routeMatches(location.pathname, spot.route);
  const box = useTarget(spot && onRoute && !minimised ? spot.targets : []);

  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const measure = () => setPanelSize({ width: el.offsetWidth, height: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spot?.title, minimised, onRoute]);
  // A window (such as Record sale) closes when anything outside it is pressed, so the panel goes read-only then.
  useEffect(() => {
    const check = () => setDialogOpen(!!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]'));
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] });
    return () => mo.disconnect();
  }, []);

  if (!spot) return null;

  const isTip = !!tip;
  const isTour = !isTip && (state.stage === 'part_exchange_tour' || state.stage === 'submissions_tour');
  const isWrapUp = !isTip && state.stage === 'wrap_up';
  const last = slide >= spots.length - 1;
  const pos = panelPosition(viewport, panelSize, box);

  const next = async () => {
    if (!last) { setSlide(slide + 1); return; }
    setBusy(true);
    const error = await save('flag', state.stage === 'part_exchange_tour' ? 'part_exchange_seen' : 'submissions_seen');
    setBusy(false);
    if (error) toast.error(error);
  };
  const finish = async () => {
    setBusy(true);
    const error = await save('finish');
    setBusy(false);
    if (error) { toast.error(error); return; }
    navigate('/help#learn-more');
  };

  const label = isTip ? 'Show me' : `Step ${state.step} of ${MANDATORY_STEPS}`;

  return createPortal(
    <>
      {box && !minimised && (
        <div
          aria-hidden
          data-testid="walkthrough-highlight"
          className="pointer-events-none fixed z-[70] rounded-md ring-2 ring-primary ring-offset-2 ring-offset-background motion-safe:transition-all"
          style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8, boxShadow: '0 0 0 200vmax hsl(var(--foreground) / 0.28)' }}
        />
      )}
      <div
        ref={panelRef}
        role="region"
        aria-label="Walkthrough"
        data-testid="walkthrough-panel"
        className="fixed z-[71] rounded-lg border border-border bg-card p-3 text-card-foreground shadow-lg"
        style={{ left: pos.left, top: pos.top, width: pos.width, pointerEvents: 'auto' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="label-text text-xs font-semibold uppercase tracking-wide text-primary">{label}</span>
          {!dialogOpen && (
            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setMinimised(!minimised)} aria-label={minimised ? 'Show walkthrough step' : 'Hide walkthrough step'}>
              {minimised ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>
          )}
        </div>
        {!isTip && <Progress value={((state.mandatoryDone ? MANDATORY_STEPS : state.step - 1) / MANDATORY_STEPS) * 100} className="mt-1 h-1.5" />}
        {!minimised && (
          <div className="mt-2 space-y-2">
            <p className="font-semibold leading-snug">{spot.title}</p>
            <p className="text-sm text-muted-foreground">{spot.body}</p>
            {!dialogOpen && (
              <div className="flex flex-wrap gap-2 pt-1">
                {!onRoute && (
                  <Button size="sm" onClick={() => navigate(spot.route)}>
                    Take me there <ArrowRight className="ml-1 h-4 w-4" />
                  </Button>
                )}
                {onRoute && isTour && <Button size="sm" disabled={busy} onClick={next}>{last ? 'Got it' : 'Next'}</Button>}
                {isWrapUp && <Button size="sm" disabled={busy} onClick={finish}>See what to learn next</Button>}
                {isTip && <Button size="sm" variant="outline" onClick={() => setTip(null)}>Done</Button>}
              </div>
            )}
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}
