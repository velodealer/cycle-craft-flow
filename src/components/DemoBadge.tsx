import { Badge } from '@/components/ui/badge';
import { useWalkthrough } from '@/hooks/useWalkthrough';

/** "Demo" label shown wherever a walkthrough demo bike (or its invoice) appears. */
export default function DemoBadge({ bikeId, show, className }: { bikeId?: string | null; show?: boolean; className?: string }) {
  const { isDemo } = useWalkthrough();
  if (!(show ?? isDemo(bikeId))) return null;
  return <Badge variant="outline" className={`border-primary text-primary ${className ?? ''}`} title="Practice bike from the walkthrough. Nothing is sent to connected services.">Demo</Badge>;
}
