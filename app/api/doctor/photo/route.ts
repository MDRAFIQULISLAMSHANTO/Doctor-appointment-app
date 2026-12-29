// POST /api/doctor/photo (form field "file") — the doctor's photo for their
// page and prescriptions. DELETE removes it. The browser already crops it to a
// square and shrinks it; the server checks type and size again and stores it
// in the public doctor-assets bucket under the doctor's own folder.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";

const BUCKET = "doctor-assets";
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX = 3 * 1024 * 1024;

/** The storage path of a photo we stored, or null for any other address. */
function ownPath(url: string | null | undefined, doctorId: string) {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  const path = decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
  return path.startsWith(`doctors/${doctorId}/`) ? path : null;
}

export async function POST(req: NextRequest) {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return bad("Choose a photo.");
  const ext = TYPES[file.type];
  if (!ext) return bad("Use a JPG, PNG or WebP photo.");
  if (file.size > MAX) return bad("The photo is too big. Use one under 3 MB.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  // Check the file really is the image type it says it is.
  const sig = Array.from(bytes.slice(0, 12));
  const isJpg = sig[0] === 0xff && sig[1] === 0xd8;
  const isPng = sig[0] === 0x89 && sig[1] === 0x50 && sig[2] === 0x4e && sig[3] === 0x47;
  const isWebp = String.fromCharCode(...sig.slice(0, 4)) === "RIFF" && String.fromCharCode(...sig.slice(8, 12)) === "WEBP";
  if (!((ext === "jpg" && isJpg) || (ext === "png" && isPng) || (ext === "webp" && isWebp))) return bad("That file isn't a photo we can use.");

  const id = ctx.doctor.id as string;
  const path = `doctors/${id}/photo-${Date.now()}.${ext}`;
  const up = await ctx.svc.storage.from(BUCKET).upload(path, bytes, { contentType: file.type, upsert: false, cacheControl: "31536000" });
  if (up.error) return bad("Couldn't upload the photo. Try again.", 500);
  const url = ctx.svc.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

  const old = ownPath(ctx.doctor.photo_url as string | null, id);
  const { error } = await ctx.svc.from("doctors").update({ photo_url: url }).eq("id", id);
  if (error) {
    await ctx.svc.storage.from(BUCKET).remove([path]);
    return bad("Couldn't save the photo. Try again.", 500);
  }
  if (old) await ctx.svc.storage.from(BUCKET).remove([old]);
  return NextResponse.json({ photo_url: url });
}

export async function DELETE() {
  const ctx = await getDoctor();
  if (!ctx) return unauthorised();
  const id = ctx.doctor.id as string;
  const old = ownPath(ctx.doctor.photo_url as string | null, id);
  const { error } = await ctx.svc.from("doctors").update({ photo_url: null }).eq("id", id);
  if (error) return bad("Couldn't remove the photo. Try again.", 500);
  if (old) await ctx.svc.storage.from(BUCKET).remove([old]);
  return NextResponse.json({ ok: true });
}
