"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, MapPin, PackageCheck, Search, Truck, X } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { readSellerCommissionLedger, sellerCommissionBalance, type SellerCommissionLedgerEntry } from "@/lib/seller-commission-ledger";

type Workspace = "orders" | "inventory" | "payouts";
type SellerOrder = { id: string; order_id: string; status: string; payment_status: string; payment_method: string | null; fulfillment_method: string | null; delivery_fee_cents: number; item_subtotal_cents: number; customer_payment_cents: number; platform_fee_cents: number; seller_net_cents: number; created_at: string };
type CustomerOrder = { id: string; order_number: number; email: string; phone: string | null; payment_status: string; shipping_address: Record<string, string>; customer_note: string | null; created_at: string };
type OrderItem = { id: string; order_id: string; product_name: string; variant_name: string | null; quantity: number; unit_price_cents: number };
type Shipment = { order_id: string; carrier: string | null; tracking_number: string | null; tracking_url: string | null; status: string };
type CommissionEntry = SellerCommissionLedgerEntry;
type StockRow = { variant_id: string; product_id: string; sku: string; name: string; quantity_on_hand: number; quantity_reserved: number; location_id: string };
type PaymentSubmission = { id: string; seller_order_id: string; receipt_path: string; original_filename: string; mime_type: string; customer_reference: string | null; status: string; submitted_at: string; signedUrl?: string };

export default function SellerOperations({ workspace }: { workspace: Workspace }) {
  const [orders, setOrders] = useState<SellerOrder[]>([]); const [customerOrders, setCustomerOrders] = useState<Map<string, CustomerOrder>>(new Map());
  const [items, setItems] = useState<Map<string, OrderItem[]>>(new Map()); const [shipments, setShipments] = useState<Map<string, Shipment>>(new Map());
  const [paymentSubmissions, setPaymentSubmissions] = useState<Map<string, PaymentSubmission>>(new Map());
  const [payouts, setPayouts] = useState<CommissionEntry[]>([]); const [stock, setStock] = useState<StockRow[]>([]); const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [storeId, setStoreId] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState(""); const [statusFilter, setStatusFilter] = useState("all"); const [paymentFilter, setPaymentFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all"); const [dateFrom, setDateFrom] = useState(""); const [dateTo, setDateTo] = useState(""); const [orderPage, setOrderPage] = useState(0);
  const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrentTime(Date.now()), 0);
    const interval = window.setInterval(() => setCurrentTime(Date.now()), 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const supabase = createClient(); const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Sign in again to access seller data."); setLoading(false); return; }
    const { data: store } = await supabase.from("seller_stores").select("id").eq("owner_id", user.id).maybeSingle();
    if (!store) { setError("No seller store is connected to this account."); setLoading(false); return; }
    setStoreId(store.id);
    if (workspace === "orders") {
      const { data, error: queryError } = await supabase.from("seller_orders").select("id, order_id, status, payment_status, payment_method, fulfillment_method, delivery_fee_cents, item_subtotal_cents, customer_payment_cents, platform_fee_cents, seller_net_cents, created_at").eq("seller_store_id", store.id).order("created_at", { ascending: false });
      if (queryError) setError(queryError.message); const rows = (data ?? []) as SellerOrder[]; setOrders(rows);
      if (rows.length) {
        const ids = rows.map((row) => row.order_id);
        const [orderResult, itemResult, shipmentResult, paymentResult] = await Promise.all([
          supabase.from("orders").select("id, order_number, email, phone, payment_status, shipping_address, customer_note, created_at").in("id", ids),
          supabase.from("order_items").select("id, order_id, product_name, variant_name, quantity, unit_price_cents").eq("seller_store_id", store.id).in("order_id", ids),
          supabase.from("shipments").select("order_id, carrier, tracking_number, tracking_url, status").eq("seller_store_id", store.id).in("order_id", ids),
          supabase.from("seller_payment_submissions").select("id, seller_order_id, receipt_path, original_filename, mime_type, customer_reference, status, submitted_at").in("seller_order_id", rows.map((row) => row.id)).order("submitted_at", { ascending: false }),
        ]);
        setCustomerOrders(new Map(((orderResult.data ?? []) as CustomerOrder[]).map((row) => [row.id, row])));
        const grouped = new Map<string, OrderItem[]>(); for (const item of (itemResult.data ?? []) as OrderItem[]) grouped.set(item.order_id, [...(grouped.get(item.order_id) ?? []), item]); setItems(grouped);
        setShipments(new Map(((shipmentResult.data ?? []) as Shipment[]).map((row) => [row.order_id, row])));
        const latest = new Map<string, PaymentSubmission>();
        for (const submission of (paymentResult.data ?? []) as PaymentSubmission[]) if (!latest.has(submission.seller_order_id)) latest.set(submission.seller_order_id, submission);
        await Promise.all([...latest.values()].map(async (submission) => { const { data: signed } = await supabase.storage.from("payment-receipts").createSignedUrl(submission.receipt_path, 900); submission.signedUrl = signed?.signedUrl; }));
        setPaymentSubmissions(latest);
      } else { setCustomerOrders(new Map()); setItems(new Map()); setShipments(new Map()); setPaymentSubmissions(new Map()); }
    } else if (workspace === "payouts") {
      const { entries, error: queryError } = await readSellerCommissionLedger(store.id);
      if (queryError) setError(queryError.message); setPayouts(entries);
    } else {
      const { data: productRows, error: productError } = await supabase.from("products").select("id, name").eq("seller_store_id", store.id); if (productError) setError(productError.message);
      if (productRows?.length) { const { data: variants } = await supabase.from("product_variants").select("id, product_id, sku, name").in("product_id", productRows.map((row) => row.id)); const variantRows = variants ?? []; if (variantRows.length) { const { data: levels } = await supabase.from("inventory_levels").select("variant_id, location_id, quantity_on_hand, quantity_reserved").in("variant_id", variantRows.map((row) => row.id)); const productNames = new Map(productRows.map((row) => [row.id, row.name])); const variantNames = new Map(variantRows.map((row) => [row.id, row])); const rows = (levels ?? []).map((level) => { const variant = variantNames.get(level.variant_id); return { ...level, product_id: variant?.product_id ?? "", sku: variant?.sku ?? "", name: productNames.get(variant?.product_id ?? "") ?? variant?.name ?? "Product" } as StockRow; }); setStock(rows); setQuantities(Object.fromEntries(rows.map((row) => [row.variant_id, String(row.quantity_on_hand)]))); } else setStock([]); } else setStock([]);
    }
    setLoading(false);
  }, [workspace]);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  useEffect(() => {
    if (!storeId || workspace !== "orders") return;
    const supabase = createClient();
    const channel = supabase
      .channel(`seller-orders-workspace-${storeId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "seller_orders", filter: `seller_store_id=eq.${storeId}` }, () => void load())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [load, storeId, workspace]);
  useEffect(() => {
    if (!selectedOrderId) return;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) document.body.style.paddingRight = `${scrollbarWidth}px`;
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
    };
  }, [selectedOrderId]);
  async function updateStock(row: StockRow) { const quantity = Number(quantities[row.variant_id]); if (!Number.isInteger(quantity) || quantity < row.quantity_reserved || quantity > 100000) { setError(`Quantity must be between reserved stock (${row.quantity_reserved}) and 100,000.`); return; } setBusy(row.variant_id); setError(""); const { error: updateError } = await createClient().from("inventory_levels").update({ quantity_on_hand: quantity }).eq("variant_id", row.variant_id).eq("location_id", row.location_id); setBusy(""); if (updateError) setError(updateError.message); else { setNotice("Inventory updated."); await load(); } }
  async function advanceFulfillment(row: SellerOrder) { const nextStatus = row.status === "new" ? "accepted" : row.status === "accepted" ? "processing" : row.status === "shipped" ? "delivered" : null; if (!nextStatus) return; setBusy(row.id); setError(""); const { error: updateError } = await createClient().rpc("transition_seller_order", { target_seller_order_id: row.id, next_status: nextStatus }); setBusy(""); if (updateError) setError(updateError.message); else { setNotice(`Order moved to ${nextStatus}.`); await load(); } }
  async function saveShipment(event: FormEvent<HTMLFormElement>, row: SellerOrder) { event.preventDefault(); const form = new FormData(event.currentTarget); setBusy(row.id); setError(""); const { error: shipmentError } = await createClient().rpc("seller_save_shipment", { target_seller_order_id: row.id, shipment_carrier: form.get("carrier"), shipment_tracking_number: form.get("tracking"), shipment_tracking_url: form.get("trackingUrl") }); setBusy(""); if (shipmentError) setError(shipmentError.message); else { setNotice("Delivery details saved and the order marked shipped."); await load(); } }
  async function reviewPayment(submission: PaymentSubmission, approve: boolean) { const note = approve ? "" : window.prompt("Tell the customer why the receipt could not be verified:", "Please upload a clearer receipt showing the completed transfer."); if (!approve && note === null) return; setBusy(submission.id); setError(""); const response = await fetch("/api/seller/payment-review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ submissionId: submission.id, approve, note }) }); const result = await response.json() as { error?: string; email?: { sent: number; failed: number; skipped: boolean } }; setBusy(""); if (!response.ok) setError(result.error || "Unable to review this payment."); else { const emailMessage = result.email?.sent ? " The customer email was sent." : result.email?.skipped ? " Resend is not configured, so the email remains queued." : " Email delivery failed and was queued for retry."; setNotice((approve ? "Payment confirmed." : "Receipt rejected.") + emailMessage); await load(); } }
  async function confirmOfflinePayment(row: SellerOrder) { setBusy(row.id); setError(""); const response = await fetch("/api/seller/offline-payment", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sellerOrderId: row.id }) }); const result = await response.json() as { error?: string }; setBusy(""); if (!response.ok) setError(result.error || "Unable to confirm payment."); else { setNotice("Payment received and customer confirmation email sent."); await load(); } }

  const orderSearchTerm = orderSearch.trim().toLowerCase();
  const cutoff = dateFilter === "all" || dateFilter === "custom" || currentTime === 0 ? null : new Date(currentTime - Number(dateFilter) * 24 * 60 * 60 * 1000);
  const filteredOrders = orders.filter((row) => {
    const order = customerOrders.get(row.order_id);
    if (statusFilter !== "all" && row.status !== statusFilter) return false;
    if (paymentFilter !== "all" && row.payment_status !== paymentFilter) return false;
    const orderDate = new Date(row.created_at);
    if (cutoff && orderDate < cutoff) return false;
    if (dateFilter === "custom" && dateFrom && orderDate < new Date(`${dateFrom}T00:00:00`)) return false;
    if (dateFilter === "custom" && dateTo && orderDate > new Date(`${dateTo}T23:59:59.999`)) return false;
    if (!orderSearchTerm) return true;
    const haystack = `${order?.order_number ?? ""} ${order?.email ?? ""} ${order?.phone ?? ""} ${row.fulfillment_method ?? ""}`.toLowerCase();
    return haystack.includes(orderSearchTerm);
  });
  const ordersPerPage = 10;
  const orderPageCount = Math.ceil(filteredOrders.length / ordersPerPage);
  const currentOrderPage = Math.min(orderPage, Math.max(orderPageCount - 1, 0));
  const visibleOrders = filteredOrders.slice(currentOrderPage * ordersPerPage, currentOrderPage * ordersPerPage + ordersPerPage);

  return <section className="rounded-2xl border border-[#ede3df] bg-white p-5 shadow-sm"><div><h2 className="text-lg font-bold">{workspace === "orders" ? "Your seller orders" : workspace === "inventory" ? "Live inventory" : "BelGlow commission"}</h2><p className="mt-1 text-sm text-[#7b7072]">{workspace === "orders" ? "Verify the bank transfer before preparing only the products allocated to your store." : workspace === "inventory" ? "Update stock levels for your own product variants." : "Customers pay you directly. Confirmed sales add the 10% BelGlow commission to this balance."}</p></div>{error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}{loading ? <p className="py-12 text-center text-sm text-[#817679]">Loading…</p> : workspace === "orders" ? orders.length ? <>
      <div className="mt-5 rounded-2xl bg-[#fcf8f6] p-3 sm:p-4">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_repeat(3,minmax(145px,190px))]">
          <label className="flex min-w-0 items-center gap-2 rounded-xl border border-[#e9dfdc] bg-white px-3"><Search size={16} className="shrink-0 text-[#a85855]" /><span className="sr-only">Search orders by order number, customer email, or phone</span><input value={orderSearch} onChange={(event) => { setOrderSearch(event.target.value); setOrderPage(0); }} placeholder="Order, email, or phone" className="h-10 min-w-0 flex-1 text-sm outline-none" /></label>
          <label className="sr-only" htmlFor="order-status-filter">Order status</label><select id="order-status-filter" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setOrderPage(0); }} className="h-10 rounded-xl border border-[#e9dfdc] bg-white px-3 text-sm capitalize"><option value="all">All order statuses</option>{["new", "accepted", "processing", "shipped", "delivered", "cancelled", "refunded"].map((status) => <option key={status} value={status}>{status}</option>)}</select>
          <label className="sr-only" htmlFor="order-payment-filter">Payment status</label><select id="order-payment-filter" value={paymentFilter} onChange={(event) => { setPaymentFilter(event.target.value); setOrderPage(0); }} className="h-10 rounded-xl border border-[#e9dfdc] bg-white px-3 text-sm capitalize"><option value="all">All payment statuses</option>{["awaiting_payment", "under_review", "confirmed", "rejected", "due_on_delivery", "due_on_pickup"].map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select>
          <label className="flex items-center gap-2 rounded-xl border border-[#e9dfdc] bg-white px-3"><CalendarDays size={16} className="shrink-0 text-[#a85855]" /><span className="sr-only">Filter orders by date</span><select value={dateFilter} onChange={(event) => { setDateFilter(event.target.value); setOrderPage(0); }} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"><option value="all">All dates</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="custom">Custom dates</option></select></label>
        </div>
        {dateFilter === "custom" && <div className="mt-2 grid gap-2 sm:grid-cols-2"><label className="text-xs font-semibold text-[#756a6d]">From<input type="date" value={dateFrom} onChange={(event) => { setDateFrom(event.target.value); setOrderPage(0); }} className="mt-1 h-10 w-full rounded-xl border border-[#e9dfdc] bg-white px-3 text-sm text-[#292527]" /></label><label className="text-xs font-semibold text-[#756a6d]">To<input type="date" value={dateTo} onChange={(event) => { setDateTo(event.target.value); setOrderPage(0); }} className="mt-1 h-10 w-full rounded-xl border border-[#e9dfdc] bg-white px-3 text-sm text-[#292527]" /></label></div>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3"><p className="text-xs text-[#756a6d]">{filteredOrders.length} of {orders.length} orders</p>{(orderSearch || statusFilter !== "all" || paymentFilter !== "all" || dateFilter !== "all") && <button type="button" onClick={() => { setOrderSearch(""); setStatusFilter("all"); setPaymentFilter("all"); setDateFilter("all"); setDateFrom(""); setDateTo(""); setOrderPage(0); }} className="text-xs font-bold text-[#9b5a57] underline">Clear filters</button>}</div>
      {filteredOrders.length ? <div className="mt-2 divide-y divide-[#eee5e1]">{visibleOrders.map((row) => {
        const order = customerOrders.get(row.order_id);
        const submission = paymentSubmissions.get(row.id);
        return <article key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff1f3] text-[#d8446e]"><PackageCheck size={19} /></span>
          <div className="min-w-[180px] flex-1"><p className="font-bold">Order #{order?.order_number ?? row.order_id.slice(0, 8)}</p><p className="mt-0.5 truncate text-xs text-[#817679]">{order?.email ?? "Customer"}{order?.phone ? ` - ${order.phone}` : ""} - {new Date(row.created_at).toLocaleDateString()}</p></div>
          <div className="flex items-center gap-2"><span className="rounded-full bg-[#fff3ef] px-2.5 py-1 text-xs font-semibold capitalize text-[#9b5a57]">{row.status}</span><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${row.payment_status === "confirmed" ? "bg-emerald-50 text-emerald-700" : row.payment_status === "under_review" ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>{row.payment_status.replaceAll("_", " ")}</span></div>
          <div className="min-w-[120px] text-right"><p className="text-xs font-bold">BZ${(row.customer_payment_cents / 100).toFixed(2)}</p><p className="text-[11px] text-[#817679]">Your net BZ${(row.seller_net_cents / 100).toFixed(2)}</p></div>
          <button type="button" onClick={() => setSelectedOrderId(row.id)} className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-[#d9c2bd] px-3 py-2 text-xs font-bold text-[#9b5a57]">View <ArrowRight size={13} /></button>
          {selectedOrderId === row.id && <SellerOrderModal row={row} order={order} orderItems={items.get(row.order_id) ?? []} shipment={shipments.get(row.order_id)} submission={submission} busy={busy} onClose={() => setSelectedOrderId(null)} onAdvance={advanceFulfillment} onConfirmOffline={confirmOfflinePayment} onReviewPayment={reviewPayment} onSaveShipment={saveShipment} />}
        </article>;
      })}</div> : <p className="mt-5 rounded-xl bg-[#faf6f4] p-5 text-center text-sm text-[#756a6d]">No orders match these filters.</p>}
      {orderPageCount > 1 && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#eee5e1] pt-3"><p className="text-xs text-[#756a6d]">Showing {currentOrderPage * ordersPerPage + 1} to {Math.min((currentOrderPage + 1) * ordersPerPage, filteredOrders.length)} of {filteredOrders.length}</p><div className="flex items-center gap-2"><button type="button" disabled={currentOrderPage === 0} onClick={() => setOrderPage(currentOrderPage - 1)} className="inline-flex items-center gap-1 rounded-lg border border-[#e5d9d5] px-3 py-2 text-xs font-bold disabled:opacity-40"><ChevronLeft size={15} />Previous</button><span className="text-xs text-[#756a6d]">{currentOrderPage + 1} / {orderPageCount}</span><button type="button" disabled={currentOrderPage >= orderPageCount - 1} onClick={() => setOrderPage(currentOrderPage + 1)} className="inline-flex items-center gap-1 rounded-lg border border-[#e5d9d5] px-3 py-2 text-xs font-bold disabled:opacity-40">Next<ChevronRight size={15} /></button></div></div>}
    </> : <p className="mt-5 rounded-xl bg-[#faf6f4] p-5 text-sm text-[#756a6d]">No orders have been allocated to your store.</p> : workspace === "inventory" ? stock.length ? <div className="mt-5 divide-y divide-[#eee5e1]">{stock.map((row) => <article key={`${row.variant_id}-${row.location_id}`} className="flex flex-wrap items-center gap-3 py-4"><div className="min-w-0 flex-1"><p className="font-semibold">{row.name}</p><p className="mt-1 text-xs text-[#817679]">SKU {row.sku} · {row.quantity_reserved} reserved</p></div><input aria-label={`Stock quantity for ${row.name}`} type="number" min={row.quantity_reserved} value={quantities[row.variant_id] ?? "0"} onChange={(event) => setQuantities((current) => ({ ...current, [row.variant_id]: event.target.value }))} className="h-10 w-24 rounded-lg border border-[#ddd3d0] px-3 text-sm" /><button disabled={Boolean(busy)} onClick={() => void updateStock(row)} className="rounded-lg border border-[#d9c2bd] px-3 py-2 text-xs font-bold text-[#9b5a57] disabled:opacity-50">Save stock</button></article>)}</div> : <p className="mt-5 rounded-xl bg-[#faf6f4] p-5 text-sm text-[#756a6d]">No inventory records found.</p> : payouts.length ? <><div className="mt-5 rounded-xl bg-[#fff3ef] p-4"><p className="text-xs font-bold uppercase tracking-[.12em] text-[#9b5a57]">Current commission balance</p><p className="mt-1 font-serif text-3xl font-bold">BZ${(sellerCommissionBalance(payouts) / 100).toFixed(2)}</p></div><div className="mt-3 divide-y divide-[#eee5e1]">{payouts.map((entry) => <article key={entry.id} className="flex justify-between gap-4 py-4"><div><p className="font-semibold capitalize">{entry.entry_type.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-[#817679]">{entry.description} · {new Date(entry.created_at).toLocaleDateString()}</p></div><strong className={entry.amount_cents < 0 ? "text-emerald-700" : "text-[#a45a56]"}>{entry.amount_cents < 0 ? "−" : "+"}BZ${(Math.abs(Number(entry.amount_cents)) / 100).toFixed(2)}</strong></article>)}</div></> : <p className="mt-5 rounded-xl bg-[#faf6f4] p-5 text-sm text-[#756a6d]">No commission charges have been recorded yet.</p>}</section>;
}

function SellerOrderModal({ row, order, orderItems, shipment, submission, busy, onClose, onAdvance, onConfirmOffline, onReviewPayment, onSaveShipment }: {
  row: SellerOrder;
  order?: CustomerOrder;
  orderItems: OrderItem[];
  shipment?: Shipment;
  submission?: PaymentSubmission;
  busy: string;
  onClose: () => void;
  onAdvance: (row: SellerOrder) => Promise<void>;
  onConfirmOffline: (row: SellerOrder) => Promise<void>;
  onReviewPayment: (submission: PaymentSubmission, approve: boolean) => Promise<void>;
  onSaveShipment: (event: FormEvent<HTMLFormElement>, row: SellerOrder) => Promise<void>;
}) {
  const address = order?.shipping_address ?? {};
  const canFulfill = row.payment_status === "confirmed" || row.payment_method === "pay_on_delivery" || row.payment_method === "pay_on_pickup";
  const next = canFulfill ? (row.status === "new" ? "Accept order" : row.status === "accepted" ? "Start processing" : row.status === "shipped" && row.payment_status === "confirmed" ? "Mark delivered" : null) : null;

  return <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-hidden overscroll-none bg-[#211a1d]/45 p-2 backdrop-blur-[2px] sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="seller-order-dialog-title" className="relative flex h-[min(900px,calc(100dvh-1rem))] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] bg-[#fffaf9] shadow-[0_30px_90px_rgba(55,31,39,.28)] sm:h-[min(900px,calc(100dvh-2rem))]">
      <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eee1e5] bg-white px-5 py-4 sm:px-7"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#b55f5c]">Seller order details</p><h2 id="seller-order-dialog-title" className="mt-1 text-2xl font-black">Order #{order?.order_number ?? row.order_id.slice(0, 8)}</h2><p className="mt-1 text-xs text-[#817679]">{order?.email ?? "Customer"}{order?.phone ? ` · ${order.phone}` : ""}</p></div><button type="button" onClick={onClose} aria-label="Close order details" className="rounded-full bg-[#fff1f3] p-2 text-[#9b514f]"><X size={20} /></button></header>
      <div className="min-h-0 flex-1 touch-pan-y space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
        <section className="rounded-2xl border border-[#eadfdb] bg-white p-4"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#fff3ef] px-3 py-1 text-xs font-semibold capitalize text-[#9b5a57]">{row.status}</span><span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${row.payment_status === "confirmed" ? "bg-emerald-50 text-emerald-700" : row.payment_status === "under_review" ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>{row.payment_status.replaceAll("_", " ")}</span><span className="text-xs capitalize text-[#817679]">{row.fulfillment_method?.replaceAll("_", " ")} · {row.payment_method?.replaceAll("_", " ")}</span>{next && <button disabled={busy === row.id} onClick={() => void onAdvance(row)} className="ml-auto rounded-lg bg-[#bf6d68] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{next}</button>}</div><div className="mt-4 grid gap-3 text-sm sm:grid-cols-3"><div><p className="text-xs font-bold uppercase tracking-[.1em] text-[#817679]">Customer pays</p><strong className="mt-1 block">BZ${(row.customer_payment_cents / 100).toFixed(2)}</strong></div><div><p className="text-xs font-bold uppercase tracking-[.1em] text-[#817679]">BelGlow commission</p><strong className="mt-1 block">BZ${(row.platform_fee_cents / 100).toFixed(2)}</strong></div><div><p className="text-xs font-bold uppercase tracking-[.1em] text-[#817679]">Your net</p><strong className="mt-1 block">BZ${(row.seller_net_cents / 100).toFixed(2)}</strong></div></div></section>

        {row.payment_status.startsWith("due_on_") && <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><span>Collect <strong>BZ${(row.customer_payment_cents / 100).toFixed(2)}</strong> {row.payment_method === "pay_on_pickup" ? "when the customer picks up" : "when you deliver"}.</span><button disabled={busy === row.id} onClick={() => void onConfirmOffline(row)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Confirm payment received</button></section>}
        {submission?.status === "pending" && <section className="rounded-xl border border-sky-200 bg-sky-50 p-4"><p className="font-bold text-sky-950">Payment receipt awaiting your verification</p><p className="mt-1 text-sm text-sky-900">{submission.original_filename}{submission.customer_reference ? ` · Reference ${submission.customer_reference}` : ""} · Submitted {new Date(submission.submitted_at).toLocaleString()}</p>{submission.signedUrl ? <div className="mt-3 overflow-hidden rounded-xl border border-sky-200 bg-white"><div className="relative h-[min(52vh,520px)] w-full bg-[#f5f1ef]">{submission.mime_type === "application/pdf" ? <iframe src={submission.signedUrl} title={"Payment receipt for order #" + (order?.order_number ?? "")} className="h-full w-full" /> : <Image src={submission.signedUrl} alt={"Payment receipt from " + (order?.email ?? "customer")} fill unoptimized sizes="(max-width: 768px) 100vw, 800px" className="object-contain" />}</div><a href={submission.signedUrl} target="_blank" rel="noreferrer" className="block border-t border-sky-100 px-3 py-2 text-xs font-bold text-sky-800 underline">Open receipt in a new tab</a></div> : <p className="mt-3 rounded-lg bg-amber-100 p-3 text-xs text-amber-950">The receipt preview is unavailable. Reload the order before confirming payment.</p>}<div className="mt-3 flex flex-wrap gap-2"><button disabled={Boolean(busy)} onClick={() => void onReviewPayment(submission, false)} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50">Reject receipt</button><button disabled={Boolean(busy) || !submission.signedUrl} onClick={() => void onReviewPayment(submission, true)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Confirm BZ${(row.customer_payment_cents / 100).toFixed(2)} received</button></div><p className="mt-2 text-xs text-sky-800">Check your bank account independently. A receipt image alone is not proof that funds settled.</p></section>}
        {!submission && row.payment_status === "awaiting_payment" && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Waiting for the customer to transfer BZ${(row.customer_payment_cents / 100).toFixed(2)} and upload a receipt.</p>}

        <section className="grid gap-4 rounded-2xl border border-[#eadfdb] bg-white p-4 lg:grid-cols-2"><div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-[#817679]"><PackageCheck size={15} />Your items</p><div className="mt-2 space-y-2">{orderItems.map((item) => <p key={item.id} className="flex justify-between gap-3 text-sm"><span>{item.product_name}{item.variant_name && item.variant_name !== "Default" ? ` · ${item.variant_name}` : ""} × {item.quantity}</span><strong>BZ${(item.unit_price_cents * item.quantity / 100).toFixed(2)}</strong></p>)}</div></div><div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-[#817679]"><MapPin size={15} />Fulfillment details</p><p className="mt-2 text-sm leading-6 text-[#655b60]">{row.fulfillment_method === "pickup" ? "Store pickup" : <>{address.recipient_name || "Customer"}<br />{address.address_line_1}{address.address_line_2 ? `, ${address.address_line_2}` : ""}<br />{address.city}{address.district ? `, ${address.district}` : ""}</>}</p>{address.delivery_notes && <p className="mt-2 rounded-lg bg-[#faf6f4] p-2 text-xs text-[#6f6468]">Notes: {address.delivery_notes}</p>}{order?.customer_note && <p className="mt-2 rounded-lg bg-[#faf6f4] p-2 text-xs text-[#6f6468]">Order note: {order.customer_note}</p>}</div></section>

        {row.status === "processing" && <form onSubmit={(event) => void onSaveShipment(event, row)} className="grid gap-3 rounded-xl bg-[#faf6f4] p-4 sm:grid-cols-3"><label className="text-xs font-bold">Delivery method or carrier<input name="carrier" required defaultValue={shipment?.carrier ?? "Seller-arranged delivery"} className="mt-1 h-10 w-full rounded-lg border border-[#ddd3d0] px-3 font-normal" /></label><label className="text-xs font-bold">Tracking/reference <span className="font-normal">(optional)</span><input name="tracking" defaultValue={shipment?.tracking_number ?? ""} className="mt-1 h-10 w-full rounded-lg border border-[#ddd3d0] px-3 font-normal" /></label><label className="text-xs font-bold">Tracking link <span className="font-normal">(optional)</span><input name="trackingUrl" type="url" defaultValue={shipment?.tracking_url ?? ""} className="mt-1 h-10 w-full rounded-lg border border-[#ddd3d0] px-3 font-normal" /></label><button disabled={busy === row.id} className="rounded-lg bg-[#292326] px-4 py-2.5 text-xs font-bold text-white sm:col-span-3 sm:justify-self-start"><Truck size={15} className="mr-2 inline" />Save delivery and mark shipped</button></form>}
        {shipment && row.status !== "processing" && <p className="rounded-xl bg-[#f3faf5] p-3 text-sm text-emerald-800"><Truck size={16} className="mr-2 inline" />{shipment.carrier}{shipment.tracking_number ? ` · ${shipment.tracking_number}` : ""}{shipment.tracking_url && <a href={shipment.tracking_url} target="_blank" rel="noreferrer" className="ml-2 font-bold underline">Tracking link</a>}</p>}
      </div>
    </section>
  </div>;
}
