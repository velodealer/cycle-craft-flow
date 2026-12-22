// Sample photos for the walkthrough's demo bike. They are drawn in the browser from the
// photo-guide outlines and clearly captioned, then saved through the normal upload paths
// so "Remove demo bike" clears them like any other photo.
import { assetUrl } from '@/lib/photoGuide';

export type SampleKind = 'side' | 'front' | 'rear' | 'serial' | 'register';

const OUTLINES: Partial<Record<SampleKind, string>> = {
  side: 'overlays/01-side-profile.png',
  front: 'overlays/02-front-three-quarter.png',
  rear: 'overlays/03-rear-three-quarter.png',
};

const CAPTIONS: Record<SampleKind, string> = {
  side: 'Side profile', front: 'Front three-quarter', rear: 'Rear three-quarter',
  serial: 'Serial number', register: 'Bike register check',
};

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('Could not load the sample outline'));
  img.src = src;
});

export async function samplePhoto(kind: SampleKind, frameNumber: string): Promise<{ blob: Blob; width: number; height: number; file: File }> {
  const size = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#26323d';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1b242c';
  ctx.fillRect(0, size * 0.78, size, size * 0.22);
  ctx.textAlign = 'center';
  const outline = OUTLINES[kind];
  if (outline) {
    const img = await loadImage(assetUrl(outline));
    ctx.drawImage(img, 0, 0, size, size);
  } else if (kind === 'serial') {
    ctx.fillStyle = '#3a4854';
    ctx.fillRect(size * 0.12, size * 0.36, size * 0.76, size * 0.24);
    ctx.fillStyle = '#d7dee4';
    ctx.font = 'bold 84px monospace';
    ctx.fillText(frameNumber, size / 2, size * 0.51);
  } else {
    ctx.strokeStyle = '#5fd08a';
    ctx.lineWidth = 34; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(size * 0.38, size * 0.42); ctx.lineTo(size * 0.47, size * 0.52); ctx.lineTo(size * 0.63, size * 0.33);
    ctx.stroke();
    ctx.fillStyle = '#d7dee4';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('No match found', size / 2, size * 0.66);
    ctx.font = '44px monospace';
    ctx.fillText(frameNumber, size / 2, size * 0.73);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('SAMPLE PHOTO', size / 2, size * 0.9);
  ctx.font = '40px sans-serif';
  ctx.fillStyle = '#b8c4ce';
  ctx.fillText(CAPTIONS[kind], size / 2, size * 0.95);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the sample photo'))), 'image/jpeg', 0.85));
  return { blob, width: size, height: size, file: new File([blob], `sample-${kind}.jpg`, { type: 'image/jpeg' }) };
}
