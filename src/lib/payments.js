// Paying a business directly, with its own accounts and QR codes: plain helpers. No database calls here.
// NIRMAAN never holds money, and a transaction number is only a claim: the business's team checks it (migrations 0025 and 0040).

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

/** Orders that need a person now. An unpaid "pay first" order does not: that is how fake orders stay quiet. */
export const needsYou = (order) =>
  order.status === "new" || (order.status === "awaiting_payment" && order.payment_method === "whatsapp" && order.payment_status === "unpaid") || (order.status !== "cancelled" && isWaitingForCheck(order));
/** The same for a query, without the payments to check: those have their own number. */
export const NEEDS_YOU_QUERY = "status.eq.new,and(status.eq.awaiting_payment,payment_method.eq.whatsapp,payment_status.eq.unpaid)";

/** Counts as a sale: not cancelled, and not still waiting for its money. */
export const isSale = (status) => !["cancelled", "awaiting_payment", "payment_check"].includes(status);

export const orderPath = (slug, token) => `/s/${encodeURIComponent(slug)}/order/${encodeURIComponent(token)}`;

/** The same tidy-up and rule as submit_payment() in the database. "" means it does not look like a transaction number. */
export function cleanRef(text) {
  const ref = String(text ?? "").replace(/\s/g, "").toUpperCase();
  return /^[A-Z0-9-]{4,40}$/.test(ref) ? ref : "";
}

/** What the checkout offers. `cod` is the old name for: agree on WhatsApp first (0032). Anything unreadable means that. */
export function paymentOptions(data) {
  if (!data || typeof data !== "object" || (data.cod !== true && data.qr !== true)) return { cod: true, qr: false, methods: [] };
  const methods = data.qr === true && Array.isArray(data.methods) ? data.methods.filter((m) => typeof m?.id === "string" && typeof m?.name === "string" && m.name) : [];
  return { cod: data.cod === true, qr: data.qr === true, methods };
}

/** A warning for the owner about the QR they chose, or "". */
export function qrWarning(text) {
  // Nepal's bank and Fonepay codes use the international EMV format. "010212" marks a code made for one single payment.
  if (/^000201010212/.test(text)) return "This QR looks like it was made for one payment only. Use the permanent QR that your bank or wallet gave your shop.";
  if (/^https?:\/\//i.test(text)) return "This QR opens a web page. Make sure it is your payment QR and not a poster or menu QR.";
  return "";
}

/** @param {any} form @param {number} methodsOn how many ways to pay are switched on @returns {{ok: true, value: object} | {ok: false, error: string}} */
export function checkPaymentSettings(form, methodsOn) {
  const value = {
    cod_on: Boolean(form.cod_on),
    qr_on: Boolean(form.qr_on),
    whatsapp: waNumber(form.whatsapp),
    staff_confirm: form.staff_confirm !== false,
  };
  if (!value.cod_on && !value.qr_on) return { ok: false, error: "Keep at least one payment option on." };
  if (value.qr_on && methodsOn < 1) return { ok: false, error: "Add a way to pay first." };
  if (String(form.whatsapp ?? "").trim() && !value.whatsapp) return { ok: false, error: "Enter a WhatsApp number like 98XXXXXXXX, or leave it empty." };
  return { ok: true, value };
}

export const METHOD_KINDS = {
  esewa: { name: "eSewa", account: "eSewa ID (phone number)" },
  khalti: { name: "Khalti", account: "Khalti ID (phone number)" },
  bank: { name: "Bank or mobile banking", account: "Account number" },
  qr: { name: "Payment QR", account: "" },
  manual: { name: "Other", account: "" },
};
export const EMPTY_METHOD = { kind: "esewa", name: "eSewa", payee_name: "", account_no: "", bank_name: "", bank_branch: "", qr_text: "", instructions: "", is_on: true, is_default: false };

// What a kind does not use is emptied, so an account the owner no longer sees is never shown to customers.
const NOT_USED = { esewa: ["bank_name", "bank_branch"], khalti: ["bank_name", "bank_branch"], bank: [], qr: ["account_no", "bank_name", "bank_branch"], manual: ["payee_name", "account_no", "bank_name", "bank_branch", "qr_text"] };

/** The same rules as the payment_methods table. @returns {{ok: true, value: any} | {ok: false, error: string}} */
export function checkMethod(form) {
  const v = Object.fromEntries(Object.keys(EMPTY_METHOD).map((k) => [k, typeof form[k] === "string" ? form[k].trim() : form[k]]));
  for (const field of NOT_USED[v.kind] ?? []) v[field] = "";
  const bad = (/** @type {string} */ error) => ({ ok: /** @type {const} */ (false), error });
  if (!v.name) return bad("Give this way to pay a name.");
  if (v.kind === "manual") {
    if (v.instructions.length < 5) return bad("Write how the customer pays.");
    return { ok: true, value: v };
  }
  if (v.payee_name.length < 2) return bad("Enter the account name customers will see when they pay.");
  const hasQr = v.qr_text.length >= 8;
  if (v.kind === "qr" && !hasQr) return bad("Add your payment QR.");
  if (!hasQr && v.account_no.length < 4) return bad("Add the account number or a QR.");
  if (v.kind === "bank" && !hasQr && v.bank_name.length < 2) return bad("Enter the name of the bank.");
  return { ok: true, value: v };
}

// Where the money of an order is (orders.payment_status). Separate from where the order is (orders.status).
export const PAYMENT_STATUS = {
  unpaid: { name: "Not paid", tone: "neutral" },
  payment_submitted: { name: "Payment to check", tone: "warn" },
  verification_pending: { name: "Being checked", tone: "warn" },
  partially_paid: { name: "Partly paid", tone: "info" },
  paid: { name: "Paid", tone: "good" },
  payment_rejected: { name: "Payment rejected", tone: "bad" },
  refunded: { name: "Refunded", tone: "neutral" },
};
/** The customer sent a payment that nobody answered yet. */
export const isWaitingForCheck = (order) => ["payment_submitted", "verification_pending"].includes(order.payment_status);

export const REJECT_REASONS = ["Payment not received", "Incorrect amount", "Invalid transaction reference", "Duplicate payment evidence", "Incorrect merchant account"];

export const money = (n) => "Rs. " + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** What is still to pay. The same rule as order_due() in the database. */
export function amountDue(order) {
  const paid = Number(order.paid_amount) || 0;
  if (order.paid_at && !paid) return 0;
  const kept = paid - (Number(order.refunded_amount) || 0);
  return Math.max(0, Math.round((Number(order.total) - (Number(order.refund_off) || 0) - kept) * 100) / 100);
}

/** The money an order brought in, by the same rule as the books (money_in in the database). A claim or an unpaid order brings nothing. A cancelled order keeps its payments until they are given back. */
export function moneyOf(order) {
  const paid = Number(order.paid_amount) || 0;
  if (paid) return paid - (Number(order.refunded_amount) || 0);
  return isSale(order.status) && (order.paid_at || (order.status === "delivered" && order.payment_method === "cod")) ? Number(order.total) || 0 : 0;
}

/** An amount as typed: digits with at most two decimals. 0 when it is not one. */
export function cleanAmount(text) {
  const value = String(text ?? "").replace(/[,\s]/g, "");
  return /^\d{1,7}(\.\d{1,2})?$/.test(value) ? Number(value) : 0;
}

/** Opens WhatsApp with a text that is ready to send. Nothing is sent until the person taps send. "" without a usable number. */
export function waLink(number, text) {
  const n = waNumber(number);
  return n ? "https://wa.me/" + n + "?text=" + encodeURIComponent(text) : "";
}

/** The customer tells the store about a payment. */
export const claimText = ({ store, orderNo, name, amount, ref, method }) =>
  [`Hello ${store}, I sent a payment for order #${orderNo}.`, name && "Name: " + name, "Amount: " + money(amount), method && "Paid with: " + method, ref && "Transaction number: " + ref, "Please check it."].filter(Boolean).join("\n");

/** The store asks the customer about a payment. */
export const askText = (order, amount) =>
  `Hello ${order.customer_name}, regarding your NIRMAAN order #${order.order_no}, we need to confirm your payment of NPR ${Number(amount).toLocaleString("en-IN", { maximumFractionDigits: 2 })}. Please share your transaction details or payment confirmation.`;

const NEWS = {
  confirmed: "is confirmed", preparing: "is being prepared", ready: "is ready", delivered: "was delivered. Thank you", cancelled: "was cancelled",
};
function openNews(order) {
  if (isWaitingForCheck(order)) return "is waiting: we are checking your payment";
  switch (order.payment_status) {
    case "partially_paid": return "is waiting for the rest of its payment: " + money(amountDue(order));
    case "refunded": return amountDue(order) > 0 ? "is waiting for its payment: we gave your last one back" : "is closed: we gave your money back";
    case "payment_rejected": return "still needs a payment: we could not accept the last one";
    case "paid": return "is paid";
    default: return order.status === "new" ? "was received" : "is waiting for its payment";
  }
}
/** The store tells the customer the news of an order, with the link to its page. */
export function newsText(order, store, link) {
  const rest = NEWS[order.status] && order.status !== "cancelled" && order.payment_status === "partially_paid" ? ". " + money(amountDue(order)) + " is still to pay" : "";
  return `Hello ${order.customer_name}, your order #${order.order_no} at ${store} ${NEWS[order.status] ?? openNews(order)}${rest}.\n${link}`;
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
