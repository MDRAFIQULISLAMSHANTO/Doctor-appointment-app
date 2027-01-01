import { clinicNow, minutesToLabel } from "@/lib/booking/slots";
import { longDate, time, type Lang } from "@/lib/i18n";

/** "6:42 PM", or with the day when it isn't today. */
export function clock(lang: Lang, iso: string) {
  const at = clinicNow(new Date(iso));
  const label = time(lang, minutesToLabel(at.minutes));
  return at.date === clinicNow().date ? label : `${longDate(lang, at.date)}, ${label}`;
}
