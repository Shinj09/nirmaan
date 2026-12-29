// Checks and shrinks pictures in the browser. No database code here, so public pages can use it without downloading that.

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
