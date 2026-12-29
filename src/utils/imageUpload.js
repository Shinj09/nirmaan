import { supabase } from "../lib/supabase.js";
import { prepareImage, validateImageFile } from "./prepareImage.js";

const BUCKET = "business-media";

export { validateImageFile };

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Could not read this image."));
    reader.readAsDataURL(blob);
  });
}

// A small copy of a photo for the AI to look at (smaller is faster and cheaper).
// It is sent to the AI only: it is not stored anywhere.
export async function prepareImageForAi(file, maxSize = 1024) {
  const blob = await prepareImage(file, maxSize);
  return { mime: blob.type, data: await blobToBase64(blob) };
}

export async function uploadBusinessImage(businessId, file, maxSize = 1200) {
  const blob = await prepareImage(file, maxSize);
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const path = businessId + "/" + crypto.randomUUID() + "." + ext;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, path };
}

// Chat photos go to a private bucket, in the conversation's own folder (migration 0018).
// Only people who can read the message can open them, through short-lived links.
export const CHAT_BUCKET = "chat-photos";

export async function uploadChatPhoto(threadId, file, maxSize = 1600) {
  const blob = await prepareImage(file, maxSize);
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const path = threadId + "/" + crypto.randomUUID() + "." + ext;
  const { error } = await supabase.storage.from(CHAT_BUCKET).upload(path, blob, { contentType: blob.type, upsert: false });
  if (error) throw new Error(/row-level security|Unauthorized|403/i.test(error.message) ? "You cannot send photos here, or you have sent too many today." : error.message);
  return path;
}

// Staff photos go to a private bucket, in the business's own folder (migration 0022).
// Only the business's team can open them, through short-lived links (see src/lib/staffPhotos.js).
export const STAFF_BUCKET = "staff-photos";

/**
 * Uploads a staff photo and returns its file name in the private bucket (saved in people.photo_path).
 * @param {string} businessId
 * @param {File} file
 */
export async function uploadStaffPhoto(businessId, file, maxSize = 400) {
  const blob = await prepareImage(file, maxSize);
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const path = businessId + "/" + crypto.randomUUID() + "." + ext;
  const { error } = await supabase.storage.from(STAFF_BUCKET).upload(path, blob, { contentType: blob.type, upsert: false });
  if (error) throw new Error(/row-level security|Unauthorized|403/i.test(error.message) ? "Only the owner or an admin can add staff photos." : error.message);
  return path;
}

/**
 * Best effort: removes a staff photo nothing uses any more (it was replaced, or its person was deleted).
 * @param {string | null | undefined} path
 */
export async function deleteStaffPhoto(path) {
  if (path) await supabase.storage.from(STAFF_BUCKET).remove([path]);
}

// Best effort: removes the old file when a photo is replaced or removed.
/**
 * Deletes website photos that the server reported as unused by the live website, the draft and every kept version
 * (save_website_draft, publish_website and restore_website_version return them).
 * @param {unknown} urls
 */
export function deleteFreedImages(urls) {
  for (const url of Array.isArray(urls) ? urls : []) {
    if (typeof url === "string") deleteBusinessImage(url);
  }
}

export async function deleteBusinessImage(url) {
  if (!url) return;
  const marker = "/storage/v1/object/public/" + BUCKET + "/";
  const i = url.indexOf(marker);
  if (i < 0) return;
  const path = decodeURIComponent(url.slice(i + marker.length));
  await supabase.storage.from(BUCKET).remove([path]);
}