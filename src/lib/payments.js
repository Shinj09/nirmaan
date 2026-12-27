// Paying a business directly with its own payment QR: plain helpers. No database calls here.
// NIRMAAN never holds money, and a transaction number is only a claim: the business's team checks it (migration 0025).

export const ORDER_STATUS = {
  awaiting_payment: { name: "Waiting", style: "bg-slate-200 text-slate-600" },
  payment_check: { name: "Check payment", style: "bg-amber-100 text-amber-800" },
  new: { name: "New", style: "bg-amber-100 text-amber-800" },
  confirmed: { name: "Confirmed", style: "bg-blue-100 text-blue-800" },
  preparing: { name: "Preparing", style: "bg-purple-100 text-purple-800" },
  ready: { name: "Ready", style: "bg-teal-100 text-teal-800" },
  delivered: { name: "Delivered", style: "bg-green-100 text-green-800" },
  cancelled: { name: "Cancelled", style: "bg-slate-200 text-slate-600" },
};

/** Orders that need a person now. */
export const NEEDS_YOU = ["new", "payment_check"];

/** Counts as a sale: not cancelled, and not still waiting for its money. */
export const isSale = (status) => !["cancelled", "awaiting_payment", "payment_check"].includes(status);

export const orderPath = (slug, token) => `/s/${encodeURIComponent(slug)}/order/${encodeURIComponent(token)}`;

/** The same tidy-up and rule as send_payment() in the database. "" means it does not look like a transaction number. */
export function cleanRef(text) {
  const ref = String(text ?? "").replace(/\s/g, "").toUpperCase();
  return /^[A-Z0-9-]{4,40}$/.test(ref) ? ref : "";
}

/** What the checkout offers. `cod` is the old name for: agree on WhatsApp first (0032). Anything unreadable means that. */
export function paymentOptions(data) {
  if (!data || typeof data !== "object" || (data.cod !== true && data.qr !== true)) return { cod: true, qr: false };
  return { cod: data.cod === true, qr: data.qr === true };
}

/** A warning for the owner about the QR they chose, or "". */
export function qrWarning(text) {
  // Nepal's bank and Fonepay codes use the international EMV format. "010212" marks a code made for one single payment.
  if (/^000201010212/.test(text)) return "This QR looks like it was made for one payment only. Use the permanent QR that your bank or wallet gave your shop.";
  if (/^https?:\/\//i.test(text)) return "This QR opens a web page. Make sure it is your payment QR and not a poster or menu QR.";
  return "";
}

/** @returns {{ok: true, value: object} | {ok: false, error: string}} */
export function checkPaymentSettings(form) {
  const value = {
    cod_on: Boolean(form.cod_on),
    qr_on: Boolean(form.qr_on),
    qr_text: String(form.qr_text ?? ""),
    payee_name: String(form.payee_name ?? "").trim(),
    instructions: String(form.instructions ?? "").trim(),
  };
  if (!value.cod_on && !value.qr_on) return { ok: false, error: "Keep at least one payment option on." };
  if (value.qr_on && value.qr_text.length < 8) return { ok: false, error: "Add your payment QR first." };
  if (value.qr_on && value.payee_name.length < 2) return { ok: false, error: "Enter the account name customers will see when they pay." };
  return { ok: true, value };
}

/**
 * Reads the text inside a QR picture, on this device. The picture itself is not uploaded.
 * @param {File} file
 */
export async function readQr(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Please choose a JPG, PNG or WebP picture.");
  if (file.size > 10 * 1024 * 1024) throw new Error("This picture is too large (maximum 10 MB).");
  const [{ default: jsQR }, picture] = await Promise.all([
    import("jsqr"),
    createImageBitmap(file).catch(() => {
      throw new Error("This file is not a valid picture.");
    }),
  ]);
  try {
    // Posters and screenshots differ a lot in size, and some only read well when made smaller.
    for (const max of [1200, 700, 400]) {
      const scale = Math.min(1, max / Math.max(picture.width, picture.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(picture.width * scale));
      canvas.height = Math.max(1, Math.round(picture.height * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) break;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const text = jsQR(pixels.data, pixels.width, pixels.height)?.data;
      // eslint-disable-next-line no-control-regex
      if (text && text.length >= 8 && text.length <= 800 && !/[\u0000-\u001f\u007f]/.test(text)) return text;
    }
  } finally {
    picture.close();
  }
  throw new Error("No QR code could be read in this picture. Try a sharper one, cut close around the QR.");
}

/** A number for a wa.me link: digits with the country code. A plain Nepali mobile number gets 977. "" when it cannot be one. */
export function waNumber(text) {
  const n = String(text ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (/^9\d{9}$/.test(n)) return "977" + n;
  return /^[1-9]\d{10,14}$/.test(n) ? n : "";
}
