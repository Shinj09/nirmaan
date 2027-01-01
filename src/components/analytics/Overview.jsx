import { ListSkeleton } from "../ui/Skeleton.jsx";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Card } from "../ui/Card.jsx";
import { formatRs, sumAmounts } from "../../lib/fees.js";
import { booksCall, buckets, comparison, downloadCsv } from "../../lib/books.js";
import { RankBars, TimeChart } from "./Charts.jsx";

const SOURCE = { order: "Website orders", booking: "Finished bookings", fee: "Fees", sale: "Walk-in sales" };
const METHOD = { cash: "Cash", bank: "Bank, QR and wallets", credit: "Pays later" };
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hour = (/** @type {number} */ h) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
const number = (/** @type {any[]} */ rows) => rows.map((r) => ({ ...r, amount: Number(r.amount), count: Number(r.count ?? r.quantity ?? 0) }));

function Tile({ label, value, note = "" }) {
  return (
    <Card className="!p-4">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
      {note && <p className="mt-1 text-xs text-slate-600">{note}</p>}
    </Card>
  );
}

/** What sells, when, and to how many people. */
export default function Overview({ business, from, to, school }) {
  const [data, setData] = useState(/** @type {any} */ (null));
  const [error, setError] = useState("");
  const [by, setBy] = useState("amount");
  useEffect(() => {
    let open = true;
    setData(null);
    booksCall("business_analytics", { p_business: business.id, p_from: from, p_to: to }).then((r) => {
      if (!open) return;
      setError(r.error);
      setData(r.data);
    });
    return () => { open = false; };
  }, [business.id, from, to]);

  if (error) return <p role="alert" className="text-sm text-red-600">{error}</p>;
  if (!data) return <ListSkeleton />;

  const total = Number(data.total);
  const unpaid = Number(data.methods.find((/** @type {any} */ m) => m.id === "credit")?.amount ?? 0);
  const repaid = Number(data.repaid ?? 0);
  const length = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const items = number(data.items).sort((a, b) => (by === "amount" ? b.amount - a.amount : b.count - a.count));
  const billed = number(data.billed);
  const missed = [[data.cancelled_orders, "Cancelled orders"], [data.no_shows, "Bookings where nobody came"]].filter(([n]) => n > 0).map(([n, what]) => `${what}: ${n}`).join(". ");
  const busy = (/** @type {any[]} */ rows, /** @type {(id: number) => string} */ name) => number(rows).map((r) => ({ ...r, key: String(r.id), label: name(r.id), note: r.count + "x" }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={unpaid || repaid ? "Sold" : "Money in"} value={formatRs(total)} note={[unpaid && `${formatRs(unpaid)} of it on credit`, comparison(total, Number(data.before_total), length)].filter(Boolean).join(". ")} />
        {(unpaid > 0 || repaid > 0) && <Tile label="Received" value={formatRs(sumAmounts([total, -unpaid, repaid]))} note={repaid ? `${formatRs(repaid)} of it was credit that was paid back` : "Without the part on credit"} />}
        <Tile label={unpaid || repaid ? "Sales" : "Payments"} value={data.count} note={data.count ? `${formatRs(Math.round(total / data.count))} on average` : ""} />
        {!school && <Tile label="Customers" value={data.customers} note={data.customers ? `${data.returning} had bought before. Walk-ins are not counted.` : "From orders and bookings"} />}
        <Tile label="Enquiries" value={data.enquiries} note="Messages from your website" />
      </div>
      {missed && <p className="text-sm text-slate-600">{missed}.</p>}

      {data.count === 0 ? (
        <Card><p className="text-sm text-slate-600">{repaid ? `Nothing was sold during this period. ${formatRs(repaid)} of older credit was paid back.` : "No money came in during this period."} {school ? "Fee payments you record appear here." : "Paid orders, finished bookings with a price and walk-in sales appear here."}</p></Card>
      ) : (
        <Card as="section"><h2 className="font-semibold">Money in over time</h2><TimeChart rows={buckets(data.days, from, to)} /></Card>
      )}

      {items.length > 0 && (
        <Card as="section">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">What sells most</h2>
            <div className="flex flex-wrap gap-2">
              {[["amount", "By money"], ["count", "By number sold"]].map(([id, name]) => (
                <button key={id} type="button" aria-pressed={by === id} onClick={() => setBy(id)} className={"min-h-11 rounded-full px-4 text-sm " + (by === id ? "bg-forest-900 text-white" : "ring-1 ring-sage-300 hover:bg-sage-100")}>{name}</button>
              ))}
              <button type="button" onClick={() => downloadCsv(`best-sellers-${from}-${to}`, [["Item", "Number sold", "Amount"], ...items.map((i) => [i.name, i.count, i.amount])])} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm ring-1 ring-sage-300 hover:bg-sage-100"><Download className="h-4 w-4" aria-hidden="true" /> Excel</button>
            </div>
          </div>
          <RankBars rows={items.slice(0, 15).map((i) => ({ key: i.kind + i.name, label: i.name, amount: by === "amount" ? i.amount : i.count, note: by === "amount" ? `${i.count} sold` : formatRs(i.amount) }))} value={(r) => (by === "amount" ? formatRs(r.amount) : `${r.amount} sold`)} />
          {items.length > 15 && <p className="mt-3 text-xs text-slate-500">The first 15 of {items.length}. The Excel file has them all.</p>}
        </Card>
      )}
      {billed.length > 0 && <Card as="section"><h2 className="mb-1 font-semibold">What you billed</h2><p className="mb-4 text-sm text-slate-600">Fees on the bills of this period, paid or not.</p><RankBars rows={billed.map((b) => ({ key: b.name, label: b.name, amount: b.amount, note: `${b.count} times` }))} /></Card>}

      {data.count > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card as="section"><h2 className="mb-4 font-semibold">Where it came from</h2><RankBars rows={number(data.sources).map((s) => ({ ...s, key: s.id, label: SOURCE[s.id], note: s.count + "x" }))} /></Card>
          <Card as="section"><h2 className="mb-4 font-semibold">How it was paid</h2><RankBars rows={number(data.methods).map((m) => ({ ...m, key: m.id, label: METHOD[m.id], note: m.count + "x" }))} /></Card>
          {length >= 7 && <Card as="section"><h2 className="mb-4 font-semibold">Days of the week</h2><RankBars rows={busy(data.weekdays, (d) => WEEKDAY[d])} /></Card>}
          {data.hours.length > 0 && <Card as="section"><h2 className="mb-4 font-semibold">Hours of the day</h2><RankBars rows={busy(data.hours, hour)} /></Card>}
        </div>
      )}
      {!school && data.count > 0 && data.unsold.length > 0 && (
        <Card as="section"><h2 className="font-semibold">Not sold in this period</h2><p className="mt-2 text-sm text-slate-600">{data.unsold.join(", ")}{data.unsold.length === 30 && " and more"}</p></Card>
      )}
    </div>
  );
}
