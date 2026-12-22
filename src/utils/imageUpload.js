import { supabase } from "../lib/supabase.js";

const BUCKET = "business-media";
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];
const MAX_INPUT_BYTES = 10 * 1024 * 1024;

// Quick check used when the owner picks a file. Returns "" if fine, or a message.
export function validateImageFile(file) {
  if (!ALLOWED.includes(file.type)) return "Please choose a JPG, PNG or WebP image.";
  if (file.size > MAX_INPUT_BYTES) return "This image is too large (maximum 10 MB).";
  return "";
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This file is not a valid image."));
    };
    img.src = url;
  });
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function draw(img, w, h, background) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

// Shrinks the image and re-encodes it (this also removes hidden camera/location data).
export async function prepareImage(file, maxSize) {
  const problem = validateImageFile(file);
  if (problem) throw new Error(problem);
  const img = await loadImage(file);
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  let blob = await toBlob(draw(img, w, h, null), "image/webp", 0.82);
  if (!blob || blob.type !== "image/webp") {
    // Some browsers cannot make WebP. Use JPG on a white background instead.
    blob = await toBlob(draw(img, w, h, "#ffffff"), "image/jpeg", 0.85);
  }
  if (!blob) throw new Error("Could not process this image.");
  return blob;
}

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