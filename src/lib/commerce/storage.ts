import { randomUUID } from "node:crypto";
import { PRODUCT_BUCKET, serviceClient } from "./supabase";

const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Stores a product photo and returns its public URL. Supabase Storage in
 * production; without Supabase the image is kept inline as a data URL so the
 * admin still works locally (it disappears on restart with everything else).
 */
export async function storeProductPhoto(file: File): Promise<string> {
  const ext = TYPES[file.type];
  if (!ext) throw new Error("Photos must be JPEG, PNG or WebP.");
  if (file.size > MAX_BYTES) throw new Error("That photo is too large (4 MB max).");
  const bytes = Buffer.from(await file.arrayBuffer());

  const client = serviceClient();
  if (!client) return `data:${file.type};base64,${bytes.toString("base64")}`;

  const path = `${randomUUID()}.${ext}`;
  const { error } = await client.storage
    .from(PRODUCT_BUCKET)
    .upload(path, bytes, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return client.storage.from(PRODUCT_BUCKET).getPublicUrl(path).data.publicUrl;
}
