import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { VeloDealerLogo } from '@/components/brand/VeloDealerLogo';
import BikeReferenceSettings from '@/components/settings/BikeReferenceSettings';
import ShopAddressSettings from '@/components/settings/ShopAddressSettings';
import InvoiceBrandingSettings from '@/components/settings/InvoiceBrandingSettings';
import StorageBays from '@/components/settings/StorageBays';
import { useWalkthrough } from '@/hooks/useWalkthrough';
import { VAT_REGISTERED_KEY } from '@/hooks/useVatRegistered';
import { MANDATORY_STEPS, STEP_TITLES, needsWelcome } from '@/lib/walkthroughRules';
import { stageSpots } from '@/lib/walkthroughContent';
import { cn } from '@/lib/utils';

export const onboardingKey = (businessId: string) => `onboarding:${businessId}`;

/** VAT registered: Yes or No, with nothing chosen until the dealer picks. */
function VatChoice({ chosen, onSaved }: { chosen: boolean; onSaved: () => void }) {
  const { businessId } = useAuth();
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<boolean | null>(null);
  const save = async (value: boolean) => {
    setSaving(true);
    const { error } = await supabase.from('app_settings')
      .upsert({ key: `${VAT_REGISTERED_KEY}:${businessId}`, business_id: businessId, value: value as never }, { onConflict: 'key' });
    setSaving(false);
    if (error) { toast.error(`Could not save: ${error.message}`); return; }
    setPicked(value);
    toast.success(value ? 'VAT registered — VAT figures are shown' : 'Not VAT registered — VAT is hidden everywhere');
    onSaved();
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Is your business VAT registered?</CardTitle>
        <CardDescription>If you are not registered, VAT disappears from every screen. You can change this later in Settings.</CardDescription>
      </CardHeader>
      <CardContent>
        <div role="radiogroup" aria-label="VAT registered" data-tour="vat-choice" className="flex gap-3">
          {[true, false].map((value) => (
            <Button key={String(value)} type="button" role="radio" size="lg" className="min-w-24"
              aria-checked={chosen && picked === value}
              variant={chosen && picked === value ? 'default' : 'outline'}
              disabled={saving} onClick={() => save(value)}>
              {value ? 'Yes' : 'No'}
            </Button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function OnboardingPage() {
  const { user, profile, loading } = useAuth();
  const walkthrough = useWalkthrough();
  const { facts, state, refresh, save } = walkthrough;
  const [starting, setStarting] = useState(false);

  if (loading || (user && walkthrough.loading)) return null;
  if (!user) return <Navigate to="/auth" replace />;

  const welcome = needsWelcome(facts);
  const inSetup = state.active && state.mode === 'first' && state.step <= 3;
  // Setup is finished (or this person is not the one doing it): the rest happens in the app.
  if (profile && !welcome && !inSetup) {
    const next = state.active && state.stage ? stageSpots(state.stage, { demo: facts.demoBike?.id, partExchange: facts.partExchangeBikeId, demoStatus: facts.demoBike?.status })[0].route : '/dashboard';
    return <Navigate to={next === '/onboarding' ? '/dashboard' : next} replace />;
  }

  const start = async () => {
    setStarting(true);
    const error = await save('start_first');
    setStarting(false);
    if (error) toast.error(error);
  };

  return (
    <div className="min-h-screen bg-background pb-56 sm:pb-10">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-3 px-4">
          <VeloDealerLogo variant="symbol" className="size-7" />
          <span className="flex-1 font-semibold">Set up your dealership</span>
          {!welcome && <Button asChild variant="ghost" size="sm"><Link to="/dashboard">Use the app</Link></Button>}
        </div>
      </header>

      {welcome ? (
        <div className="mx-auto max-w-xl p-4 pt-10 md:pt-16">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Welcome to VeloDealer</CardTitle>
              <CardDescription className="text-base">
                In eight short steps you will set up your shop and take a demo bike from intake to a sale, so you know how every part works.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button size="lg" onClick={start} disabled={starting}>Start</Button>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-3">
              <h1 className="text-xl font-semibold">Step {state.step} of {MANDATORY_STEPS}: {STEP_TITLES[state.step - 1]}</h1>
            </div>
            <Progress value={((state.step - 1) / MANDATORY_STEPS) * 100} className="h-2" />
            <ol className="flex flex-wrap gap-2 pt-1 text-sm">
              {STEP_TITLES.slice(0, 3).map((title, i) => (
                <li key={title} className={cn('flex items-center gap-1.5 rounded-md border px-2.5 py-1',
                  i + 1 === state.step ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground')}>
                  {i + 1 < state.step ? <Check className="h-4 w-4" /> : <span>{i + 1}</span>}
                  {title}
                </li>
              ))}
            </ol>
          </div>

          <div className="space-y-4">
            {state.stage === 'address' && (
              <>
                <ShopAddressSettings onSaved={refresh} />
                <BikeReferenceSettings />
                <p className="text-sm text-muted-foreground">
                  {facts.address ? 'Address saved. ' : 'Save your shop address. '}
                  {facts.prefix ? 'Prefix saved.' : 'Then press Save prefix to carry on.'}
                </p>
              </>
            )}
            {state.stage === 'vat' && (
              <>
                <VatChoice chosen={facts.vatChosen} onSaved={refresh} />
                <p className="text-sm text-muted-foreground">Optional for now: your logo, bank details and invoice footer. They are also in Settings.</p>
                <InvoiceBrandingSettings />
              </>
            )}
            {state.stage === 'bays' && <StorageBays quickRun />}
          </div>
        </div>
      )}
    </div>
  );
}
