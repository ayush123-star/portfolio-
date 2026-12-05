import { getAdminSupabaseClient, PORTFOLIO_BUCKET } from "@/lib/supabase";

// Certificate / avatar images aur background music ke liye. Sirf local dev mein.
const TYPES = {
  "image/png": { ext: "png", max: 5 },
  "image/jpeg": { ext: "jpg", max: 5 },
  "image/webp": { ext: "webp", max: 5 },
  "image/gif": { ext: "gif", max: 5 },
  "audio/mpeg": { ext: "mp3", max: 20 },
  "audio/ogg": { ext: "ogg", max: 20 },
  "audio/wav": { ext: "wav", max: 20 },
  "audio/x-wav": { ext: "wav", max: 20 },
  "audio/mp4": { ext: "m4a", max: 20 },
  "audio/x-m4a": { ext: "m4a", max: 20 },
};

export async function POST(request) {
  // Sirf dev + sirf localhost (dev server network pe bhi khulta hai)
  const host = (request.headers.get("host") || "").replace(/:\d+$/, "");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(host);
  if (process.env.NODE_ENV !== "development" || !local) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const supabaseAdmin = getAdminSupabaseClient();
  if (!supabaseAdmin) {
    return Response.json(
      {
        error:
          "SUPABASE_SECRET_KEY missing hai. my-app/.env.local mein Supabase Secret/Service-Role key add karke `npm run dev` restart karein.",
      },
      { status: 500 },
    );
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return Response.json({ error: "No file" }, { status: 400 });
  }
  const type = TYPES[file.type];
  if (!type) {
    return Response.json(
      {
        error:
          "Ye file type allowed nahi hai (image: PNG/JPG/WEBP/GIF, music: MP3/OGG/WAV/M4A)",
      },
      { status: 400 },
    );
  }
  if (file.size > type.max * 1024 * 1024) {
    return Response.json(
      { error: `${type.max}MB se badi file nahi` },
      { status: 400 },
    );
  }

  const base =
    (file.name || "file")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9-_]+/g, "-")
      .slice(0, 40) || "file";
  const name = `${Date.now()}-${base}.${type.ext}`;
  const storagePath = `uploads/${name}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await supabaseAdmin.storage
    .from(PORTFOLIO_BUCKET)
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return Response.json(
      { error: `Supabase upload error: ${uploadError.message}` },
      { status: 500 },
    );
  }

  const { data } = supabaseAdmin.storage
    .from(PORTFOLIO_BUCKET)
    .getPublicUrl(storagePath);

  return Response.json({ path: data.publicUrl });
}
