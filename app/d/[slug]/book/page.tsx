// Older address of booking: it now lives at /<slug>/book.
import { permanentRedirect } from "next/navigation";

export default async function OldBookPage({ params }: { params: Promise<{ slug: string }> }) {
  permanentRedirect(`/${encodeURIComponent((await params).slug)}/book`);
}
