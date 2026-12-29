"use client";
import { useState } from "react";
import { Check, Copy, Download, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ds";

const markShared = () => void fetch("/api/doctor/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shared: true }) });

export function PosterActions({ url, svg, slug, name }: { url: string; svg: string; slug: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const wa = `https://wa.me/?text=${encodeURIComponent(`Book a serial with ${name}: ${url}`)}`;

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    a.download = `bookmydoc-${slug}-qr.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
    markShared();
  }

  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); markShared(); } catch { /* the address is printed on the poster */ }
  }

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button leftIcon={<Printer size={18} aria-hidden />} onClick={() => { markShared(); window.print(); }}>Print poster</Button>
      <Button variant="secondary" leftIcon={copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />} onClick={copy}>{copied ? "Copied" : "Copy link"}</Button>
      <a href={wa} target="_blank" rel="noreferrer" onClick={markShared} className="btn btn-md btn-secondary"><MessageCircle size={18} aria-hidden /> WhatsApp</a>
      <Button variant="ghost" leftIcon={<Download size={18} aria-hidden />} onClick={download}>Download QR</Button>
    </div>
  );
}
