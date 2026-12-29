// Correcting and deleting orders: plain helpers. The database checks every rule again (migration 0028).

import { isWaitingForCheck } from "./payments.js";

/** Items must match what a QR customer paid, so they are fixed once the customer sent a payment. */
export const canChangeItems = (order) => order.status !== "payment_check" && !isWaitingForCheck(order) && (order.payment_method !== "qr" || (order.status === "awaiting_payment" && !Number(order.paid_amount)));

/** "" when the order may be deleted, otherwise the reason it stays. */
export function whyKept(order) {
  if (order.paid_at || Number(order.paid_amount) > 0) return "This order was paid, so it stays as a record. You can cancel it.";
  if (order.status === "payment_check") return "The customer says they paid. Check the payment first, or cancel the order.";
  if (order.status === "delivered") return "This order was delivered. Cancel it first if that was a mistake.";
  return "";
}

/** A cancelled order can be opened again, except one that no money came in for. Before it is fully paid, that is for people who may check payments. Old cash on delivery orders had no such step. */
export const canReopen = (order, canCheck = true) => order.status === "cancelled" && order.payment_status !== "refunded" && (order.payment_method === "cod" || Boolean(order.paid_at) || (canCheck && Number(order.paid_amount) > 0));

/** The lines of an order as the editor holds them. */
export const toLines = (order) =>
  order.order_items.map((i) => ({ key: i.id, id: i.id, name: i.name, price: Number(i.unit_price), quantity: String(i.quantity) }));

/** The choices of an item: one per size and colour, or the item itself. @returns {{ value: string, label: string, price: number, product_id: string, variant_id: string | null }[]} */
export function addChoices(products) {
  return products.flatMap((p) => {
    const sizes = [...(p.product_variants ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    if (!sizes.length) return [{ value: p.id, label: p.name, price: Number(p.price), product_id: p.id, variant_id: null }];
    return sizes.map((v) => ({
      value: p.id + ":" + v.id,
      label: `${p.name} (${[v.size, v.colour].filter(Boolean).join(", ")})`,
      price: Number(p.price),
      product_id: p.id,
      variant_id: v.id,
    }));
  });
}

export const linesTotal = (lines) => lines.reduce((sum, l) => sum + l.price * (Number(l.quantity) || 0), 0);

/**
 * Checks the form and builds the call to edit_order().
 * @returns {{ ok: true, args: Record<string, any> } | { ok: false, error: string }}
 */
export function checkOrderEdit(order, form, lines) {
  const name = form.name.trim();
  const phone = form.phone.trim();
  const address = form.address.trim();
  if (!name) return { ok: false, error: "Enter the customer's name." };
  if (phone !== order.customer_phone && !/^[0-9+ -]{7,20}$/.test(phone)) return { ok: false, error: "Enter a valid phone number." };
  if (!address) return { ok: false, error: "Enter the delivery address." };
  const args = { p_order: order.id, p_name: name, p_phone: phone, p_address: address, p_note: form.note.trim(), p_items: null };
  if (!canChangeItems(order)) return { ok: true, args };
  if (!lines.length) return { ok: false, error: "Keep at least one item. To remove everything, cancel or delete the order." };
  if (lines.length > 30) return { ok: false, error: "An order can have at most 30 different items." };
  if (lines.some((l) => !/^\d+$/.test(String(l.quantity)) || Number(l.quantity) < 1 || Number(l.quantity) > 50)) {
    return { ok: false, error: "Each item needs a quantity from 1 to 50." };
  }
  // Unchanged items are not sent, so correcting an address never touches the count of pieces.
  const same = lines.length === order.order_items.length && lines.every((l) => order.order_items.some((i) => i.id === l.id && i.quantity === Number(l.quantity)));
  if (!same) {
    args.p_items = lines.map((l) => (l.id ? { id: l.id, quantity: Number(l.quantity) } : { product_id: l.product_id, variant_id: l.variant_id, quantity: Number(l.quantity) }));
  }
  return { ok: true, args };
}
