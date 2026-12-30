"use client";
// t("My page", "আমার পেজ"): the doctor fills in the template of their public page, with the
// real page beside it as a phone would show it. One Save for everything; the
// photo saves as soon as it is chosen.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Camera, Check, Copy, ExternalLink, Plus, Trash2 } from "lucide-react";
import { Alert, Banner, Button, ButtonLink, Card, Checkbox, SegmentedControl, Tag, TextArea, TextInput, Toggle, useToast } from "@/components/ds";
import { useLang } from "@/components/i18n/LangProvider";
import { cx } from "@/lib/cx";
import { digits, longDate } from "@/lib/i18n";
import { initialsOf, LIMITS, PAGE_COLOURS, type Contact, type Education, type OtherChamber, type PageSection } from "@/lib/page";

type FeeDraft = { id: string; name: string; fee: string; follow_up_days: string };
export type PageDraft = {
  slug: string; photo_url: string | null;
  name: string; specialty: string; degrees: string; bmdc_no: string; experience_years: string; languages: string[]; expertise: string[];
  theme_color: string;
  chamber_name: string; address: string; area: string; district: string; landmark: string; chamber_phone: string; map_url: string;
  other_chambers: OtherChamber[];
  fees: FeeDraft[]; online_visits: boolean; online_pay_number: string; online_pay_method: "bkash" | "nagad";
  bio: string; education: Education[]; contacts: Contact[]; public_email: string; page_sections: PageSection[];
  notice: string; notice_until: string;
  published: boolean; bookings_paused: boolean;
};

const noChange = () => () => {};
const newId = () => Math.random().toString(36).slice(2, 10);
const SECTIONS = [
  ["who", "Photo and name", "ছবি ও নাম"], ["colour", "Colour", "রং"], ["chamber", "Chamber", "চেম্বার"], ["fees", "Services and fees", "সেবা ও ফি"], ["about", "About", "পরিচিতি"],
  ["training", "Training", "প্রশিক্ষণ"], ["contact", "Contact", "যোগাযোগ"], ["extra", "Your own sections", "নিজের অংশ"], ["notice", "Notice", "নোটিশ"], ["status", "Page status", "পেজের অবস্থা"],
] as const;

export function MyPage({ initial, full }: { initial: PageDraft; full: boolean }) {
  const router = useRouter();
  const { t } = useLang();
  const { show } = useToast();
  const [f, setF] = useState<PageDraft>(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(0);
  const [copied, setCopied] = useState(false);
  const dirty = useMemo(() => JSON.stringify(f) !== saved, [f, saved]);
  const set = <K extends keyof PageDraft>(k: K, v: PageDraft[K]) => setF((x) => ({ ...x, [k]: v }));
  const origin = useSyncExternalStore(noChange, () => window.location.origin, () => "");
  const url = `${origin}/${f.slug}`;

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [dirty]);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/doctor/page", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { show({ status: "error", title: t("Not saved", "রাখা হয়নি"), description: j.error }); return; }
      setSaved(JSON.stringify(f));
      setPreview((n) => n + 1);
      show({ status: "success", title: t("Page saved", "পেজ রাখা হয়েছে"), description: j.partial ? t("Name, photo, colour, chamber and about are saved. The rest saves after the database update.", "নাম, ছবি, রং, চেম্বার ও পরিচিতি রাখা হয়েছে। বাকিটা ডাটাবেস আপডেটের পর রাখা যাবে।") : undefined });
      router.refresh();
    } catch {
      show({ status: "error", title: t("Not saved", "রাখা হয়নি"), description: t("Check your internet and try again.", "ইন্টারনেট দেখে আবার চেষ্টা করুন।") });
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 pb-28 pt-5 md:px-8 md:pt-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-h3 font-semibold text-text-primary">{t("My page", "আমার পেজ")}</h1>
          <p className="mt-1 text-body-2 text-text-secondary">{t("What patients see when they open your link. Put it on your prescription pad, signboard and Facebook page.", "লিংক খুললে রোগীরা যা দেখেন। প্রেসক্রিপশন প্যাড, সাইনবোর্ড ও Facebook পেজে লিংকটি দিন।")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={copy} leftIcon={copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}>{copied ? t("Link copied", "লিংক কপি হয়েছে") : t("Copy link", "লিংক কপি")}</Button>
          <ButtonLink variant="secondary" size="sm" href={`/${f.slug}`} target="_blank" rel="noreferrer" leftIcon={<ExternalLink size={16} aria-hidden />}>{t("Open my page", "আমার পেজ খুলুন")}</ButtonLink>
        </div>
      </div>
      <p className="mt-2 font-mono text-body-3 text-text-secondary">{url.replace(/^https?:\/\//, "")}</p>

      {!full && (
        <Banner
          className="mt-4 rounded-12"
          status="warning"
          title={t("One database update is waiting", "একটি ডাটাবেস আপডেট বাকি")}
          description={t("Until it runs, your name, photo, colour, chamber address and About save. Fees, training, extra phones, other chambers, your own sections and Publish save after it.", "ততদিন নাম, ছবি, রং, চেম্বারের ঠিকানা ও পরিচিতি রাখা যাবে। ফি, প্রশিক্ষণ, বাড়তি ফোন, অন্য চেম্বার, নিজের অংশ ও প্রকাশ আপডেটের পর।")}
        />
      )}

      <div className="mt-6 grid gap-8 xl:grid-cols-[180px_minmax(0,1fr)_380px]">
        <nav aria-label={t("Page sections", "পেজের অংশ")} className="hidden xl:block">
          <ul className="sticky top-20 flex flex-col gap-0.5">
            {SECTIONS.map(([id, label, bn]) => (
              <li key={id}><a href={`#${id}`} className="block rounded-10 px-3 py-2 text-label-3 text-text-secondary hover:bg-background-hover hover:text-text-primary">{t(label, bn)}</a></li>
            ))}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-5">
          <Block id="who" title={t("Photo and name", "ছবি ও নাম")} description={t("A clear, recent photo helps patients know they have the right doctor.", "পরিষ্কার, সাম্প্রতিক ছবি দেখলে রোগীরা বোঝেন ঠিক ডাক্তারকেই পেয়েছেন।")}>
            <PhotoPicker name={f.name} url={f.photo_url} onChange={(u) => { set("photo_url", u); setSaved((s) => JSON.stringify({ ...JSON.parse(s), photo_url: u })); setPreview((n) => n + 1); }} />
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              <TextInput label={t("Name", "নাম")} value={f.name} onChange={(e) => set("name", e.target.value)} required hint={t("As patients know you, for example Dr. Farhana Karim.", "রোগীরা যে নামে চেনেন, যেমন ডা. ফারহানা করিম।")} />
              <TextInput label={t("Specialty", "বিশেষত্ব")} value={f.specialty} onChange={(e) => set("specialty", e.target.value)} required placeholder="Physical Medicine and Rehabilitation" />
              <TextInput label={t("Degrees", "ডিগ্রি")} value={f.degrees} onChange={(e) => set("degrees", e.target.value)} placeholder="MBBS, FCPS (Medicine)" containerClassName="md:col-span-2" />
              <TextInput label={t("BMDC registration number", "BMDC রেজিস্ট্রেশন নম্বর")} value={f.bmdc_no} onChange={(e) => set("bmdc_no", e.target.value)} placeholder="A-12345" optional />
              <TextInput label={t("Years practising", "কত বছর ধরে রোগী দেখছেন")} value={f.experience_years} onChange={(e) => set("experience_years", e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" optional />
            </div>
            <div className="mt-4">
              <TagsInput label={t("Languages you speak", "যেসব ভাষায় কথা বলেন")} values={f.languages} onChange={(v) => set("languages", v)} max={LIMITS.languages} placeholder={t("Bangla, English…", "বাংলা, ইংরেজি…")} suggestions={["Bangla", "English", "Chittagonian", "Sylheti", "Hindi", "Urdu", "Arabic"]} />
            </div>
          </Block>

          <Block id="colour" title={t("Colour", "রং")} description={t("Your page, buttons and booking use this colour. Every choice keeps text easy to read.", "পেজ, বোতাম ও বুকিংয়ে এই রং ব্যবহার হয়। প্রতিটি রঙেই লেখা সহজে পড়া যায়।")}>
            <div role="radiogroup" aria-label={t("Page colour", "পেজের রং")} className="flex flex-wrap gap-3">
              {PAGE_COLOURS.map((c) => {
                const on = f.theme_color === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={t(c.en, c.bn)}
                    title={t(c.en, c.bn)}
                    onClick={() => set("theme_color", c.hex)}
                    className={cx("grid size-11 place-items-center rounded-full ring-offset-2 transition-shadow", on ? "ring-2 ring-[color:var(--sw)]" : "hover:ring-2 hover:ring-border-secondary")}
                    style={{ background: c.hex, ["--sw" as string]: c.hex }}
                  >
                    {on && <Check size={18} className="text-white" aria-hidden />}
                  </button>
                );
              })}
            </div>
            <ColourSample hex={f.theme_color} name={f.name} />
          </Block>

          <Block id="chamber" title={t("Chamber", "চেম্বার")} description={t("Where online bookings come to. Hours are set in Settings.", "অনলাইন বুকিং যেখানে আসে। সময় সেটিংস থেকে ঠিক করুন।")}>
            <div className="grid gap-3 md:grid-cols-2">
              <TextInput label={t("Chamber name", "চেম্বারের নাম")} value={f.chamber_name} onChange={(e) => set("chamber_name", e.target.value)} placeholder="Popular Diagnostic Centre" containerClassName="md:col-span-2" />
              <TextInput label={t("Address", "ঠিকানা")} value={f.address} onChange={(e) => set("address", e.target.value)} placeholder="House 16, Road 2, Dhanmondi" containerClassName="md:col-span-2" />
              <TextInput label={t("Area", "এলাকা")} value={f.area} onChange={(e) => set("area", e.target.value)} placeholder="Dhanmondi" />
              <TextInput label={t("District", "জেলা")} value={f.district} onChange={(e) => set("district", e.target.value)} placeholder="Dhaka" />
              <TextInput label={t("Landmark", "চেনার উপায়")} value={f.landmark} onChange={(e) => set("landmark", e.target.value)} placeholder="Opposite City College, 3rd floor" optional containerClassName="md:col-span-2" />
              <TextInput label={t("Chamber phone", "চেম্বারের ফোন")} value={f.chamber_phone} onChange={(e) => set("chamber_phone", e.target.value)} inputMode="tel" placeholder="01712345678" />
              <TextInput label={t("Google Maps link", "Google Maps লিংক")} value={f.map_url} onChange={(e) => set("map_url", e.target.value)} optional hint={t("In Google Maps, find the chamber, tap Share and paste the link.", "Google Maps-এ চেম্বার খুঁজে Share চাপুন, লিংকটি এখানে দিন।")} disabled={!full} />
            </div>
            <div className="mt-3"><ButtonLink href="/doctor/settings#hours" variant="link" size="sm">{t("Change visiting hours", "রোগী দেখার সময় বদলান")}</ButtonLink></div>

            <SubList
              title={t("Other chambers", "অন্য চেম্বার")}
              hint={t("Places you also sit. Patients see the address, hours and phone; online booking stays with the chamber above.", "আর যেখানে বসেন। রোগীরা ঠিকানা, সময় ও ফোন দেখেন; অনলাইন বুকিং উপরের চেম্বারেই থাকে।")}
              items={f.other_chambers}
              max={LIMITS.chambers}
              disabled={!full}
              addLabel={t("Add another chamber", "আরেকটি চেম্বার যোগ করুন")}
              onChange={(v) => set("other_chambers", v)}
              make={() => ({ id: newId(), name: "", address: "", landmark: "", phone: "", hours: "", map_url: "" })}
              render={(c, up) => (
                <div className="grid gap-3 md:grid-cols-2">
                  <TextInput label={t("Name", "নাম")} value={c.name} onChange={(e) => up({ name: e.target.value })} />
                  <TextInput label={t("Phone", "ফোন")} value={c.phone} onChange={(e) => up({ phone: e.target.value })} inputMode="tel" optional />
                  <TextInput label={t("Address", "ঠিকানা")} value={c.address} onChange={(e) => up({ address: e.target.value })} containerClassName="md:col-span-2" />
                  <TextInput label={t("Days and hours", "দিন ও সময়")} value={c.hours} onChange={(e) => up({ hours: e.target.value })} placeholder={t("Friday, 10:00 AM to 1:00 PM", "শুক্রবার, সকাল ১০টা থেকে দুপুর ১টা")} containerClassName="md:col-span-2" />
                  <TextInput label={t("Landmark", "চেনার উপায়")} value={c.landmark} onChange={(e) => up({ landmark: e.target.value })} optional />
                  <TextInput label={t("Google Maps link", "Google Maps লিংক")} value={c.map_url} onChange={(e) => up({ map_url: e.target.value })} optional />
                </div>
              )}
            />
          </Block>

          <Block id="fees" title={t("Services and fees", "সেবা ও ফি")} description={t("Patients choose one when they book. Leave a fee empty to hide its price.", "বুক করার সময় রোগী একটি বেছে নেন। দাম লুকাতে ফি খালি রাখুন।")}>
            <SubList
              items={f.fees}
              max={20}
              disabled={!full}
              addLabel={t("Add a service", "সেবা যোগ করুন")}
              onChange={(v) => set("fees", v)}
              make={() => ({ id: `s-${newId()}`, name: "", fee: "", follow_up_days: "" })}
              render={(x, up) => (
                <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_120px_150px]">
                  <TextInput label={t("Service", "সেবা")} value={x.name} onChange={(e) => up({ name: e.target.value })} placeholder={t("New patient", "নতুন রোগী")} />
                  <TextInput label={t("Fee (৳)", "ফি (৳)")} value={x.fee} onChange={(e) => up({ fee: e.target.value.replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" />
                  <TextInput label={t("Follow-up within", "ফলো-আপের মেয়াদ")} value={x.follow_up_days} onChange={(e) => up({ follow_up_days: e.target.value.replace(/\D/g, "").slice(0, 3) })} inputMode="numeric" optional hint={t("Days", "দিন")} />
                </div>
              )}
            />
            <div className="mt-4 border-t border-border-tertiary pt-2">
              <Toggle checked={f.online_visits} onChange={(v) => set("online_visits", v)} disabled={!full} label={t("Video visits", "ভিডিও ভিজিট")} description={t("Patients can book a video visit at your usual times. You call them from Today.", "রোগীরা আপনার সময়েই ভিডিও ভিজিট বুক করতে পারেন। “আজ” থেকে আপনি কল করবেন।")} />
              {f.online_visits && (
                <div className="mt-2 grid gap-3 md:grid-cols-[180px_minmax(0,1fr)]">
                  <div>
                    <p className="mb-1.5 text-label-3 font-medium text-text-primary">{t("Fee by", "ফি নেবেন")}</p>
                    <SegmentedControl label={t("Fee by", "ফি নেবেন")} fullWidth value={f.online_pay_method} onChange={(v) => set("online_pay_method", v as "bkash" | "nagad")} segments={[{ value: "bkash", label: "bKash" }, { value: "nagad", label: "Nagad" }]} />
                  </div>
                  <TextInput label={t("Number patients send the fee to", "রোগীরা যে নম্বরে ফি পাঠাবেন")} value={f.online_pay_number} onChange={(e) => set("online_pay_number", e.target.value)} inputMode="tel" placeholder="01712345678" optional hint={t("Leave empty to take the fee another way.", "অন্যভাবে ফি নিলে খালি রাখুন।")} />
                </div>
              )}
            </div>
          </Block>

          <Block id="about" title={t("About", "পরিচিতি")} description={t("A few lines in your own words: what you treat and how you work.", "নিজের ভাষায় কয়েক লাইন: কী চিকিৎসা করেন, কীভাবে করেন।")}>
            <TextArea label={t("About you", "আপনার কথা")} value={f.bio} onChange={(e) => set("bio", e.target.value)} rows={5} maxLength={2000} showCount />
            <div className="mt-4">
              <TagsInput label={t("Treats", "যা চিকিৎসা করেন")} hint={t("Conditions or treatments patients look for.", "রোগীরা যে রোগ বা চিকিৎসা খোঁজেন।")} values={f.expertise} onChange={(v) => set("expertise", v)} max={LIMITS.expertise} placeholder={t("Back pain, diabetes…", "কোমর ব্যথা, ডায়াবেটিস…")} disabled={!full} />
            </div>
          </Block>

          <Block id="training" title={t("Training and experience", "প্রশিক্ষণ ও অভিজ্ঞতা")} description={t("Degrees, posts and where you work now. Newest first.", "ডিগ্রি, পদ ও এখন যেখানে কাজ করেন। নতুনটি আগে।")}>
            <SubList
              items={f.education}
              max={LIMITS.education}
              disabled={!full}
              addLabel={t("Add a line", "লাইন যোগ করুন")}
              onChange={(v) => set("education", v)}
              make={() => ({ id: newId(), title: "", place: "", year: "" })}
              render={(e, up) => (
                <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px]">
                  <TextInput label={t("Degree or post", "ডিগ্রি বা পদ")} value={e.title} onChange={(x) => up({ title: x.target.value })} placeholder="FCPS, Medicine" />
                  <TextInput label={t("Where", "কোথায়")} value={e.place} onChange={(x) => up({ place: x.target.value })} placeholder="BCPS" />
                  <TextInput label={t("Year", "সাল")} value={e.year} onChange={(x) => up({ year: x.target.value })} placeholder="2015" />
                </div>
              )}
            />
          </Block>

          <Block id="contact" title={t("Contact", "যোগাযোগ")} description={t("Numbers for serials and questions. The chamber phone shows first.", "সিরিয়াল ও প্রশ্নের নম্বর। চেম্বারের ফোন আগে দেখায়।")}>
            <SubList
              items={f.contacts}
              max={LIMITS.contacts}
              disabled={!full}
              addLabel={t("Add a number", "নম্বর যোগ করুন")}
              onChange={(v) => set("contacts", v)}
              make={() => ({ id: newId(), label: "", phone: "", whatsapp: false })}
              render={(c, up) => (
                <div className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <TextInput label={t("What it's for", "কীসের জন্য")} value={c.label} onChange={(e) => up({ label: e.target.value })} placeholder={t("Serial, Assistant…", "সিরিয়াল, সহকারী…")} />
                  <TextInput label={t("Phone", "ফোন")} value={c.phone} onChange={(e) => up({ phone: e.target.value })} inputMode="tel" placeholder="01712345678" />
                  <Checkbox label="WhatsApp" checked={c.whatsapp} onChange={(e) => up({ whatsapp: e.target.checked })} className="md:pt-4" />
                </div>
              )}
            />
            <div className="mt-4 max-w-md"><TextInput label={t("Email for patients", "রোগীদের জন্য ইমেইল")} value={f.public_email} onChange={(e) => set("public_email", e.target.value)} type="email" optional disabled={!full} /></div>
          </Block>

          <Block id="extra" title={t("Your own sections", "নিজের অংশ")} description={t("Anything else patients should know: what to bring, home visits, insurance, a second specialty.", "রোগীদের আর যা জানা দরকার: কী আনবেন, বাসায় দেখা, বীমা, আরেকটি বিশেষত্ব।")}>
            <SubList
              items={f.page_sections}
              max={LIMITS.sections}
              disabled={!full}
              addLabel={t("Add a section", "অংশ যোগ করুন")}
              onChange={(v) => set("page_sections", v)}
              make={() => ({ id: newId(), title: "", body: "" })}
              render={(x, up) => (
                <div className="flex flex-col gap-3">
                  <TextInput label={t("Heading", "শিরোনাম")} value={x.title} onChange={(e) => up({ title: e.target.value })} placeholder={t("Before your first visit", "প্রথমবার আসার আগে")} />
                  <TextArea label={t("Text", "লেখা")} value={x.body} onChange={(e) => up({ body: e.target.value })} rows={3} maxLength={2000} />
                </div>
              )}
            />
          </Block>

          <Block id="notice" title={t("Notice", "নোটিশ")} description={t("A short line at the top of your page, like a holiday closing.", "পেজের উপরে ছোট একটি লাইন, যেমন ছুটির খবর।")}>
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_200px]">
              <TextInput label={t("Notice", "নোটিশ")} value={f.notice} onChange={(e) => set("notice", e.target.value.slice(0, 300))} placeholder={t("The chamber is closed from 1 to 3 January.", "১ থেকে ৩ জানুয়ারি চেম্বার বন্ধ।")} optional disabled={!full} />
              <TextInput label={t("Show until", "যত দিন দেখাবে")} type="date" value={f.notice_until} onChange={(e) => set("notice_until", e.target.value)} optional disabled={!full || !f.notice} />
            </div>
          </Block>

          <Block id="status" title={t("Page status", "পেজের অবস্থা")}>
            <Toggle checked={f.published} onChange={(v) => set("published", v)} disabled={!full} label={t("Published", "প্রকাশিত")} description={f.published ? t("Anyone with the link can see your page and book.", "লিংক থাকলে যে কেউ পেজ দেখে বুক করতে পারেন।") : t("Only you can see your page. Patients see “This page isn't available”.", "শুধু আপনি পেজ দেখতে পান। রোগীরা দেখেন পেজটি নেই।")} />
            <Toggle checked={f.bookings_paused} onChange={(v) => set("bookings_paused", v)} disabled={!full} label={t("Pause new bookings", "নতুন বুকিং থামান")} description={t("Your page stays up and says you aren't taking new bookings. Booked patients keep their times.", "পেজ থাকবে, লেখা থাকবে নতুন বুকিং নিচ্ছেন না। আগের বুকিং ঠিক থাকবে।")} />
          </Block>
        </div>

        <aside className="hidden xl:block" aria-label={t("Preview", "প্রিভিউ")}>
          <div className="sticky top-20">
            <p className="mb-2 text-label-3 font-medium text-text-secondary">{dirty ? t("Preview shows your last save", "শেষবার রাখা অবস্থা দেখাচ্ছে") : t("Your page on a phone", "ফোনে আপনার পেজ")}</p>
            <div className="h-[726px] w-[380px] overflow-hidden rounded-[32px] border-[6px] border-background-dark-strong bg-background-primary shadow-layered-md">
              <iframe key={preview} title={t("Your page on a phone", "ফোনে আপনার পেজ")} src={`/${f.slug}?preview=${preview}`} className="block h-[760px] w-[390px] origin-top-left scale-[0.944]" />
            </div>
          </div>
        </aside>
      </div>

      <div className={cx("fixed inset-x-0 bottom-0 z-30 border-t border-border-tertiary bg-background-primary/95 backdrop-blur transition-transform md:left-[76px]", dirty ? "translate-y-0" : "translate-y-full")}>
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-8">
          <p className="text-label-3 font-medium text-text-primary">{t("You have changes that aren't saved", "কিছু বদল রাখা হয়নি")}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setF(JSON.parse(saved))}>{t("Undo", "আগের মতো")}</Button>
            <Button onClick={save} loading={saving}>{saving ? t("Saving…", "রাখা হচ্ছে…") : t("Save page", "পেজ রাখুন")}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Block({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <div id={id} className="scroll-mt-20">
      <Card title={title} description={description}><div className="mt-4">{children}</div></Card>
    </div>
  );
}

/** How the colour reads: a button and a selected chip, as on the page. */
function ColourSample({ hex, name }: { hex: string; name: string }) {
  const { t, lang } = useLang();
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-16 border border-border-tertiary p-4">
      <span className="grid size-12 place-items-center rounded-16 text-h6 font-semibold" style={{ background: `${hex}1a`, color: hex }}>{initialsOf(name)}</span>
      <span className="rounded-control px-4 py-2.5 text-label-3 font-medium text-white" style={{ background: hex }}>{t("Book an appointment", "অ্যাপয়েন্টমেন্ট বুক করুন")}</span>
      <span className="rounded-12 border px-3 py-2 text-label-3 font-medium" style={{ borderColor: hex, color: hex, background: `${hex}1a` }}>{longDate(lang, new Date().toISOString(), { weekday: false })}</span>
    </div>
  );
}

/** Choose a photo: cropped to a square in the browser, saved at once. */
function PhotoPicker({ name, url, onChange }: { name: string; url: string | null; onChange: (url: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { t } = useLang();
  const { show } = useToast();
  const [busy, setBusy] = useState(false);

  async function pick(file: File) {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) && !file.type.startsWith("image/")) return show({ status: "error", title: t("Choose a photo", "একটি ছবি বেছে নিন"), description: t("JPG, PNG or WebP.", "JPG, PNG বা WebP।") });
    setBusy(true);
    try {
      const blob = await squareJpeg(file, 800);
      const fd = new FormData();
      fd.append("file", new File([blob], "photo.jpg", { type: "image/jpeg" }));
      const res = await fetch("/api/doctor/photo", { method: "POST", body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) return show({ status: "error", title: t("Photo not saved", "ছবি রাখা হয়নি"), description: j.error });
      onChange(j.photo_url);
      show({ status: "success", title: t("Photo saved", "ছবি রাখা হয়েছে") });
    } catch {
      show({ status: "error", title: t("Photo not saved", "ছবি রাখা হয়নি"), description: t("That photo couldn't be read. Try another.", "ছবিটি পড়া যায়নি। অন্যটি দিন।") });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    const res = await fetch("/api/doctor/photo", { method: "DELETE" });
    setBusy(false);
    if (res.ok) onChange(null);
    else show({ status: "error", title: t("Photo not removed", "ছবি বাদ দেওয়া যায়নি") });
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <button type="button" onClick={() => input.current?.click()} className="group relative size-24 shrink-0 overflow-hidden rounded-24" aria-label={url ? t("Change photo", "ছবি বদলান") : t("Add a photo", "ছবি দিন")}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="size-full object-cover" />
        ) : (
          <span className="grid size-full place-items-center bg-brand-subtle text-h3 font-semibold text-text-brand">{initialsOf(name)}</span>
        )}
        <span className={cx("absolute inset-0 grid place-items-center bg-black/40 text-white transition-opacity", busy ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100")}>
          <Camera size={22} aria-hidden />
        </span>
      </button>
      <div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>{url ? t("Change photo", "ছবি বদলান") : t("Add a photo", "ছবি দিন")}</Button>
          {url && <Button size="sm" variant="secondary" disabled={busy} onClick={remove} leftIcon={<Trash2 size={16} aria-hidden />}>{t("Remove", "বাদ দিন")}</Button>}
        </div>
        <p className="mt-2 text-body-3 text-text-secondary">{t("Face and shoulders, plain background. We crop it to a square.", "মুখ ও কাঁধ, সাদামাটা পেছন। আমরা চারকোনা করে কেটে নিই।")}</p>
      </div>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => { const x = e.target.files?.[0]; if (x) pick(x); }} />
    </div>
  );
}

/** Centre-crops to a square and shrinks to `size` pixels, as a JPEG. */
async function squareJpeg(file: File, size: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2.6, side, side, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", 0.88));
}

/** Words typed with Enter or a comma become tags. */
function TagsInput({ label, hint, values, onChange, max, placeholder, suggestions = [], disabled }: { label: string; hint?: string; values: string[]; onChange: (v: string[]) => void; max: number; placeholder?: string; suggestions?: string[]; disabled?: boolean }) {
  const { t, lang } = useLang();
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(",").map((x) => x.trim()).filter(Boolean);
    const next = [...values];
    for (const p of parts) if (next.length < max && !next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, 40));
    onChange(next);
    setText("");
  };
  const left = suggestions.filter((s) => !values.includes(s)).slice(0, 5);
  return (
    <div>
      <TextInput
        label={label}
        hint={hint ?? t(`Press Enter after each one. Up to ${max}.`, `প্রতিটির পর Enter চাপুন। সর্বোচ্চ ${digits(lang, max)}টি।`)}
        value={text}
        placeholder={placeholder}
        disabled={disabled || values.length >= max}
        onChange={(e) => { const v = e.target.value; if (v.endsWith(",")) add(v); else setText(v); }}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (text.trim()) add(text); } else if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1)); }}
        onBlur={() => { if (text.trim()) add(text); }}
        optional
      />
      {(values.length > 0 || left.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-2">
          {values.map((v) => <Tag key={v} onDismiss={disabled ? undefined : () => onChange(values.filter((x) => x !== v))}>{v}</Tag>)}
          {!disabled && values.length < max && left.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="inline-flex min-h-8 items-center gap-1 rounded-8 border border-dashed border-border-secondary px-2.5 text-label-3 text-text-secondary hover:border-brand-base hover:text-text-brand">
              <Plus size={14} aria-hidden />{s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A list of repeated rows (fees, chambers, phones…) with add, remove and move up. */
function SubList<T extends { id: string }>({ title, hint, items, max, disabled, addLabel, onChange, make, render }: {
  title?: string; hint?: string; items: T[]; max: number; disabled?: boolean; addLabel: string;
  onChange: (v: T[]) => void; make: () => T; render: (item: T, update: (patch: Partial<T>) => void) => ReactNode;
}) {
  const { t } = useLang();
  const update = (i: number) => (patch: Partial<T>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className={cx(title && "mt-6 border-t border-border-tertiary pt-5")}>
      {title && <p className="text-label-2 font-semibold text-text-primary">{title}</p>}
      {hint && <p className="mt-0.5 text-body-2 text-text-secondary">{hint}</p>}
      {disabled && <Alert className="mt-3" status="information" title={t("Saves after the database update", "ডাটাবেস আপডেটের পর রাখা যাবে")} />}
      <ol className={cx("flex flex-col gap-3", (title || hint) && "mt-3")}>
        {items.map((item, i) => (
          <li key={item.id} className="rounded-16 border border-border-tertiary p-4">
            <fieldset disabled={disabled} className="min-w-0">
              {render(item, update(i))}
            </fieldset>
            <div className="mt-2 flex justify-end gap-1">
              {i > 0 && (
                <button type="button" disabled={disabled} onClick={() => { const n = [...items]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; onChange(n); }} className="flex h-9 items-center gap-1 rounded-control px-3 text-label-3 text-text-secondary hover:bg-background-hover hover:text-text-primary" aria-label={t("Move up", "উপরে তুলুন")}>
                  <ArrowUp size={16} aria-hidden /> {t("Up", "উপরে")}
                </button>
              )}
              <button type="button" disabled={disabled} onClick={() => onChange(items.filter((_, j) => j !== i))} className="flex h-9 items-center gap-1 rounded-control px-3 text-label-3 text-text-secondary hover:bg-background-hover hover:text-status-error-base" aria-label={t("Remove", "বাদ দিন")}>
                <Trash2 size={16} aria-hidden /> {t("Remove", "বাদ দিন")}
              </button>
            </div>
          </li>
        ))}
      </ol>
      {items.length < max && (
        <Button className={cx(items.length > 0 && "mt-3")} variant="secondary" size="sm" disabled={disabled} leftIcon={<Plus size={16} aria-hidden />} onClick={() => onChange([...items, make()])}>{addLabel}</Button>
      )}
    </div>
  );
}
