// The printable A4 poster: the doctor, a QR code to their page, chamber and hours.
// Server-safe (no hooks), so the page and previews can both render it.

const WEEK = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"] as const;
export type Day = { day_of_week: string; is_open: boolean | null; start_time: string | null; end_time: string | null; second_start?: string | null; second_end?: string | null };

/** "Sat – Wed  5:00 PM – 9:00 PM", one line per run of days with the same hours. */
export function hoursLines(rows: Day[]) {
  const by = new Map(rows.map((r) => [r.day_of_week, r]));
  const lines: { days: string; time: string }[] = [];
  let run: { first: string; last: string; time: string } | null = null;
  const flush = () => { if (run) lines.push({ days: run.first === run.last ? run.first : `${run.first} – ${run.last}`, time: run.time }); run = null; };
  for (const d of WEEK) {
    const r = by.get(d);
    const time = r?.is_open && r.start_time && r.end_time
      ? `${r.start_time} – ${r.end_time}${r.second_start && r.second_end ? `, ${r.second_start} – ${r.second_end}` : ""}`
      : null;
    if (!time) { flush(); continue; }
    if (run && run.time === time) run.last = d;
    else { flush(); run = { first: d, last: d, time }; }
  }
  flush();
  return lines;
}


export type PosterProps = {
  name: string; degrees?: string | null; specialty?: string | null; svg: string; shown: string; theme?: string | null;
  chamber?: string | null; address?: string; hours: { days: string; time: string }[]; phone?: string | null;
};

export function Poster({ name: n, degrees, specialty, svg, shown, theme, chamber, address, hours, phone }: PosterProps) {
  // Sizes are in container units (cqw), so the sheet looks the same on screen
  // and on A4 paper.
  return (
    <article className="poster mx-auto aspect-[210/297] w-full max-w-[560px] overflow-hidden rounded-16 border border-border-tertiary bg-white text-[#171717] shadow-layered-sm [container-type:inline-size] print:max-w-none print:rounded-none print:border-0 print:shadow-none">
      <div className="h-[2cqw]" style={{ background: theme || "var(--brand-base)" }} />
      <div className="flex h-[calc(100%-2cqw)] flex-col items-center px-[8cqw] pb-[6cqw] pt-[7cqw] text-center">
        <p className="text-[3cqw] font-medium leading-snug text-[#525252]">Book your serial online · অনলাইনে সিরিয়াল নিন</p>
        <h2 className="mt-[2.5cqw] text-[6.6cqw] font-semibold leading-[1.12] [text-wrap:balance]">{n}</h2>
        {(degrees || specialty) && <p className="mt-[1.5cqw] text-[2.9cqw] leading-snug text-[#525252] [text-wrap:balance]">{[degrees, specialty].filter(Boolean).join(" · ")}</p>}
        <div className="mt-[5cqw] w-[46cqw] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-[4cqw] text-[3.4cqw] font-semibold leading-snug">Scan with your phone camera</p>
        <p className="mt-[0.8cqw] text-[3cqw] leading-snug text-[#525252]">ফোনের ক্যামেরা দিয়ে স্ক্যান করুন</p>
        <p className="mt-[1.6cqw] font-mono text-[2.6cqw] text-[#525252]">{shown}</p>
        <div className="mt-auto w-full border-t border-[#ebebeb] pt-[3.5cqw] text-[2.8cqw] leading-[1.6] text-[#404040]">
          {chamber && <p className="font-medium text-[#171717]">{chamber}</p>}
          {address && <p>{address}</p>}
          {hours.map((h) => <p key={h.days}>{h.days} · {h.time}</p>)}
          {phone && <p>Call {phone}</p>}
        </div>
      </div>
    </article>
  );
}
