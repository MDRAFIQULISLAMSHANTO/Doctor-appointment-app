// What the sign-in, reset and join screens hear back from the server, in Bangla.
import { say } from "@/components/patient/shared";
import type { Lang } from "@/lib/i18n";

const BN: Record<string, string> = {
  "Enter your email or phone.": "ইমেইল বা মোবাইল নম্বর লিখুন।",
  "Enter a valid email address or phone number.": "সঠিক ইমেইল বা মোবাইল নম্বর লিখুন।",
  "Enter your email or phone and your password.": "ইমেইল বা মোবাইল নম্বর ও পাসওয়ার্ড লিখুন।",
  "That email or phone and password don't match. Check them, or reset your password.": "ইমেইল বা নম্বরের সাথে পাসওয়ার্ড মিলছে না। দেখে আবার লিখুন, বা নতুন পাসওয়ার্ড নিন।",
  "Start again: enter your email or phone.": "আবার শুরু করুন: ইমেইল বা মোবাইল নম্বর লিখুন।",
  "Your reset session ended. Send a new code.": "সময় শেষ। নতুন কোড পাঠান।",
  "This reset link has expired. Send a new code.": "লিংকের সময় শেষ। নতুন কোড পাঠান।",
  "We couldn't send the code. Try again.": "কোড পাঠানো যায়নি। আবার চেষ্টা করুন।",
  "We couldn't send the code. Try again in a minute.": "কোড পাঠানো যায়নি। এক মিনিট পরে আবার চেষ্টা করুন।",
  "Too many codes asked for. Wait a minute, then try again.": "অনেকবার কোড চাওয়া হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।",
  "That code is wrong or has expired. Check the latest email, or send a new code.": "কোড ভুল বা সময় শেষ। সর্বশেষ ইমেইল দেখুন, বা নতুন কোড পাঠান।",
  "Choose a different password, then send a new code.": "অন্য পাসওয়ার্ড দিন, তারপর নতুন কোড পাঠান।",
  "This link has expired or was already used. Ask the doctor to send a new one.": "লিংকের সময় শেষ বা আগেই ব্যবহার হয়েছে। চিকিৎসককে নতুন লিংক পাঠাতে বলুন।",
  "Use at least 8 characters for your password.": "পাসওয়ার্ডে কমপক্ষে ৮টি অক্ষর দিন।",
  "This account is used elsewhere. Sign in with it first, then open this link again.": "অ্যাকাউন্টটি অন্য জায়গায় ব্যবহার হচ্ছে। আগে সাইন ইন করুন, তারপর লিংকটি আবার খুলুন।",
  "Couldn't set your password. Try again.": "পাসওয়ার্ড রাখা যায়নি। আবার চেষ্টা করুন।",
  "An account for this number already exists. Sign in first, then open this link again.": "এই নম্বরে অ্যাকাউন্ট আছে। আগে সাইন ইন করুন, তারপর লিংকটি আবার খুলুন।",
  "Your password is set, but signing in failed. Sign in with your phone number.": "পাসওয়ার্ড রাখা হয়েছে, কিন্তু সাইন ইন হয়নি। মোবাইল নম্বর দিয়ে সাইন ইন করুন।",
  "This is a doctor's account. Sign out, then open the link again to make an assistant account.": "এটি চিকিৎসকের অ্যাকাউন্ট। সাইন আউট করে লিংকটি আবার খুলুন।",
  "This account already runs another doctor's desk.": "এই অ্যাকাউন্ট অন্য চিকিৎসকের ডেস্ক চালায়।",
};
export const authText = (lang: Lang, message: string) => (lang === "bn" ? BN[message] ?? say(lang, message) : message);
