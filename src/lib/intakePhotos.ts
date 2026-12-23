// Intake photos are told apart by their upload folder, so an unfinished intake can be resumed.
export function splitIntakePhotos(bikeId: string, photos: string[] | null | undefined) {
  const out = { intake: [] as string[], serial: [] as string[], register: [] as string[], other: [] as string[] };
  for (const url of photos || []) {
    if (url.includes(`/intake-${bikeId}/`)) out.intake.push(url);
    else if (url.includes(`/serial-${bikeId}/`)) out.serial.push(url);
    else if (url.includes(`/register-check-${bikeId}/`)) out.register.push(url);
    else out.other.push(url);
  }
  return out;
}
