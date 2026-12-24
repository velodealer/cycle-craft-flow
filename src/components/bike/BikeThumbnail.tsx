import { useState } from 'react';
import { Bike as BikeIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BikeThumbnailProps {
  photos?: string[] | null;
  listingPhotos?: string[] | null;
  alt: string;
  className?: string;
}

/** Shows the main listing image if set, else the first intake photo, else an icon. */
export default function BikeThumbnail({ photos, listingPhotos, alt, className }: BikeThumbnailProps) {
  const first = listingPhotos?.[0] || photos?.[0] || null;
  const [failed, setFailed] = useState<string | null>(null);
  const src = first && first !== failed ? first : null; // a photo that will not load shows the icon, not a broken image

  return (
    <div
      className={cn(
        'shrink-0 overflow-hidden rounded-md border bg-muted flex items-center justify-center',
        className ?? 'h-16 w-16',
      )}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(first)}
          className="h-full w-full object-cover"
        />
      ) : (
        <BikeIcon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      )}
    </div>
  );
}
