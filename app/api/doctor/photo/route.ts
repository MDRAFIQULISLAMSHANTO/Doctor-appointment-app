// POST /api/doctor/photo (form field "file") — the doctor's photo for their
// page and prescriptions. DELETE removes it. The browser already crops it to a
// square and shrinks it; the server checks type and size again and stores it
// in the public doctor-assets bucket under the doctor's own folder.
import { NextRequest, NextResponse } from "next/server";
import { bad, getDoctor, unauthorised } from "@/lib/doctor/server";
import { ASSET_BUCKET as BUCKET, imageKind } from "@/lib/images";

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
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return bad("Use a JPG, PNG or WebP photo.");
  if (file.size > MAX) return bad("The photo is too big. Use one under 3 MB.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = imageKind(file.type, bytes);
  if (!ext) return bad("That file isn't a photo we can use.");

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
