// POST /api/super-admin/upload (form field "file") — a doctor photo or logo
// chosen in the super-admin screen. Stored through the server so the browser
// key never needs write access to the bucket.
import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { ASSET_BUCKET, imageKind } from "@/lib/images";

const MAX = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user || !process.env.SUPER_ADMIN_EMAIL || user.email !== process.env.SUPER_ADMIN_EMAIL) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "Max 5MB" }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = imageKind(file.type, bytes);
  if (!ext) return NextResponse.json({ error: "Use a JPG, PNG or WebP image." }, { status: 400 });

  const svc = createServiceClient();
  const path = `uploads/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const up = await svc.storage.from(ASSET_BUCKET).upload(path, bytes, { contentType: file.type, upsert: false, cacheControl: "31536000" });
  if (up.error) return NextResponse.json({ error: "Couldn't upload the image. Try again." }, { status: 500 });
  return NextResponse.json({ url: svc.storage.from(ASSET_BUCKET).getPublicUrl(path).data.publicUrl });
}
