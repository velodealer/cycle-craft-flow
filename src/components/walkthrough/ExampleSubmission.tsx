import { ArrowLeftRight, Ban, Bike, Eye } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

/**
 * Walkthrough only: shown on Submissions when the dealership has no enquiries yet, so the
 * look-only tour has something to point at. Nothing is saved and the buttons do nothing.
 */
export default function ExampleSubmission() {
  const inert = { 'aria-disabled': true, tabIndex: -1, className: 'pointer-events-none' } as const;
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" data-tour="submissions-list">
      <Card className="border-dashed">
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">Example enquiry</Badge>
            <Badge variant="secondary">Part exchange</Badge>
            <Badge variant="outline">Reviewed</Badge>
          </div>
          <div>
            <p className="font-semibold">2021 Specialized Allez Sport</p>
            <p className="text-sm text-muted-foreground">Alex Example wants to swap this bike towards one of yours.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" {...inert}><Eye className="mr-2 h-4 w-4" /> View</Button>
            <Button size="sm" {...inert} data-tour="submission-create-bike"><Bike className="mr-2 h-4 w-4" /> Create bike</Button>
            <Button size="sm" variant="outline" {...inert} data-tour="submission-part-ex"><ArrowLeftRight className="mr-2 h-4 w-4" /> Part ex</Button>
            <Button size="sm" variant="destructive" {...inert} data-tour="submission-reject"><Ban className="mr-2 h-4 w-4" /> Reject</Button>
          </div>
          <p className="text-xs text-muted-foreground">This is only an example for the walkthrough. Nothing is saved and these buttons do nothing.</p>
        </CardContent>
      </Card>
    </div>
  );
}
