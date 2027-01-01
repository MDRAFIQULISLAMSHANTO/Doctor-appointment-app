"use client";
// Words, types and small pieces shared by the patient account screens.
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import type { StatusType } from "@/components/ds";
import type { PortalHealth, PortalPerson, PortalRx, PortalVisit } from "@/lib/patient/portal";
import { cx } from "@/lib/cx";
import type { Lang } from "@/lib/i18n";

export type Data = {
  today: string;
  people: PortalPerson[];
  visits: PortalVisit[];
  prescriptions: PortalRx[];
  canAdd: boolean;
  needsProfile?: boolean;
  smsOn: boolean;
  /** null until the database has migration 014. */
  health: PortalHealth | null;
  smsLanguage: "" | "en" | "bn" | null;
};
export type T = (en: string, bn: string) => string;
export type Tab = "home" | "visits" | "prescriptions" | "family" | "account";

export const BASE = "/patient/dashboard";
export const to = (tab: Tab, extra?: Record<string, string>) => {
  const q = new URLSearchParams({ ...(tab === "home" ? {} : { tab }), ...extra }).toString();
  return q ? `?${q}` : "?";
};

// What the server says, in Bangla. Anything not listed shows as it came.
const BN: Record<string, string> = {
  "Too many codes were sent to this number today. Try again tomorrow.": "আজ এই নম্বরে অনেকবার কোড পাঠানো হয়েছে। কাল আবার চেষ্টা করুন।",
  "A code was just sent. Wait a minute before asking for another.": "কোড এইমাত্র পাঠানো হয়েছে। এক মিনিট পরে নতুন কোড চান।",
  "We couldn't send the code. Try again in a minute.": "কোড পাঠানো যায়নি। এক মিনিট পরে আবার চেষ্টা করুন।",
  "That code is wrong or has expired. Check the latest message, or send a new code.": "কোড ভুল বা সময় শেষ। সর্বশেষ মেসেজ দেখুন, বা নতুন কোড পাঠান।",
  "You changed your number today. Try again tomorrow.": "আজ একবার নম্বর বদলেছেন। কাল আবার চেষ্টা করুন।",
  "Sign in first.": "আগে সাইন ইন করুন।",
  "Something went wrong. Try again.": "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।",
  "Check your internet and try again.": "ইন্টারনেট দেখে আবার চেষ্টা করুন।",
  "Couldn't load your records.": "আপনার রেকর্ড আনা যায়নি।",
  "Couldn't save. Try again.": "রাখা যায়নি। আবার চেষ্টা করুন।",
  "Couldn't make the account. Try again.": "অ্যাকাউন্ট খোলা যায়নি। আবার চেষ্টা করুন।",
  "Enter your full name.": "আপনার পুরো নাম লিখুন।",
  "Enter a mobile number, like 01712-345678.": "মোবাইল নম্বর লিখুন, যেমন 01712-345678।",
  "Enter your age in years.": "আপনার বয়স লিখুন।",
  "Choose female, male or other.": "নারী, পুরুষ বা অন্যান্য বেছে নিন।",
  "Tick this to keep your visits and prescriptions here.": "ভিজিট ও প্রেসক্রিপশন এখানে রাখতে টিক দিন।",
  "Use at least 8 characters.": "কমপক্ষে ৮টি অক্ষর দিন।",
  "Use 72 characters or fewer.": "৭২ অক্ষরের মধ্যে রাখুন।",
  "That password is too easy to guess. Try a short phrase.": "পাসওয়ার্ডটি সহজে অনুমান করা যায়। ছোট একটি বাক্য দিন।",
  "This number already has an account.": "এই নম্বরে আগে থেকেই অ্যাকাউন্ট আছে।",
  "This sign-in belongs to a doctor or an assistant.": "এই সাইন ইন একজন চিকিৎসক বা সহকারীর।",
  "That's already your number.": "এটিই আপনার এখনকার নম্বর।",
  "Your password isn't right.": "পাসওয়ার্ড ঠিক হয়নি।",
  "Your current password isn't right.": "এখনকার পাসওয়ার্ড ঠিক হয়নি।",
  "The new password must be different.": "নতুন পাসওয়ার্ড আলাদা হতে হবে।",
  "We couldn't save the password. Try again.": "পাসওয়ার্ড রাখা যায়নি। আবার চেষ্টা করুন।",
  "Couldn't change the number. Try again.": "নম্বর বদলানো যায়নি। আবার চেষ্টা করুন।",
  "Enter a real email address, like name@gmail.com.": "সঠিক ইমেইল লিখুন, যেমন name@gmail.com।",
  "That's already your email.": "এটিই আপনার এখনকার ইমেইল।",
  "That email can't be used.": "এই ইমেইল ব্যবহার করা যাবে না।",
  "That email is already used by another account.": "ইমেইলটি অন্য অ্যাকাউন্টে আছে।",
  "We couldn't send the confirmation email. Try again.": "নিশ্চিত করার ইমেইল পাঠানো যায়নি। আবার চেষ্টা করুন।",
  "Enter the Patient ID and portal code exactly as printed.": "রোগীর আইডি ও পোর্টাল কোড যেভাবে ছাপা আছে সেভাবে লিখুন।",
  "That Patient ID and portal code don't match. Check the prescription and try again.": "আইডি ও কোড মিলছে না। প্রেসক্রিপশন দেখে আবার লিখুন।",
  "That record is already in your account.": "রেকর্ডটি আপনার অ্যাকাউন্টে আগে থেকেই আছে।",
  "That person has their own account. They can sign in with their phone number.": "তাঁর নিজের অ্যাকাউন্ট আছে। তিনি নিজের নম্বর দিয়ে সাইন ইন করতে পারবেন।",
  "That record is already in another account. The person who added it can remove it under Family.": "রেকর্ডটি অন্য অ্যাকাউন্টে আছে। যিনি যোগ করেছেন তিনি পরিবার পাতা থেকে সরাতে পারবেন।",
  "Adding records isn't available right now. Try again later.": "এখন রেকর্ড যোগ করা যাচ্ছে না। পরে চেষ্টা করুন।",
  "Couldn't remove it. Try again.": "সরানো যায়নি। আবার চেষ্টা করুন।",
  "Only cancelled bookings can be removed from the list.": "শুধু বাতিল বুকিং তালিকা থেকে সরানো যায়।",
};
export const say = (lang: Lang, message: string) => (lang === "bn" ? BN[message] ?? message : message);

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly field?: string) {
    super(message);
  }
}

export async function send(url: string, method: string, body?: unknown) {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError("Check your internet and try again.", 0);
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(j.error ?? "Something went wrong. Try again.", res.status, j.code, j.field);
  return j;
}

const ACTIVE = ["scheduled", "checked-in", "in-consultation"];
export const isLive = (v: PortalVisit, today: string) => v.date >= today && ACTIVE.includes(v.status);
/** The chamber called it off and the day hasn't passed: the patient needs a new day. */
export const calledOff = (v: PortalVisit, today: string) => v.status === "cancelled" && v.cancelled_by === "chamber" && v.date >= today;

export function visitStatus(t: T, v: PortalVisit, today: string): { label: string; type: StatusType } | null {
  switch (v.status) {
    case "scheduled":
      if (v.date < today) return null;
      return v.moved_from ? { label: t("Moved", "সরানো হয়েছে"), type: "pending" } : { label: t("Booked", "বুক করা"), type: "information" };
    case "checked-in": return v.called ? { label: t("Called", "ডাকা হয়েছে"), type: "information" } : { label: t("Checked in", "পৌঁছেছেন"), type: "completed" };
    case "in-consultation": return { label: t("With the doctor", "চিকিৎসকের কাছে"), type: "information" };
    case "cancelled": return v.cancelled_by === "chamber" ? { label: t("Cancelled by the chamber", "চেম্বার বাতিল করেছে"), type: "error" } : { label: t("Cancelled", "বাতিল"), type: "disabled" };
    case "no-show": return { label: t("Missed", "যাওয়া হয়নি"), type: "disabled" };
    case "left-early": return { label: t("Left before the visit", "দেখানোর আগে চলে গেছেন"), type: "disabled" };
    default: return null;
  }
}

/** "Dr. X, Medicine" */
export const doctorLine = (d: PortalVisit["doctor"], place = false) => (d ? [d.name, place ? d.chamber : d.specialty].filter(Boolean).join(", ") : "");
export const medicineCount = (t: T, bn: (n: number) => string, n: number) => t(`${n} medicine${n === 1 ? "" : "s"}`, `${bn(n)}টি ওষুধ`);

export function Title({ children, sub, action }: { children: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 max-w-xl">
        <h1 className="text-h3 font-semibold text-text-primary md:text-h2">{children}</h1>
        {sub && <p className="mt-1.5 text-body-1 text-text-secondary">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-h6 font-semibold text-text-primary">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Back({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-ml-1 inline-flex h-11 w-fit items-center gap-1 rounded-8 pr-2 text-label-3 font-medium text-text-brand hover:underline">
      <ChevronLeft size={18} aria-hidden /> {children}
    </Link>
  );
}

export function Fact({ label, children, action, last }: { label: string; children: ReactNode; action?: ReactNode; last?: boolean }) {
  return (
    <div className={cx("flex items-center justify-between gap-4 py-3", !last && "border-b border-border-tertiary")}>
      <div className="min-w-0">
        <dt className="text-body-3 text-text-secondary">{label}</dt>
        <dd className="whitespace-pre-line break-words text-body-1 text-text-primary">{children}</dd>
      </div>
      {action}
    </div>
  );
}

export const linkClass = "rounded-4 text-label-3 font-medium text-text-brand hover:underline";
