"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { Package, Trash2, X } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { isExternalProductImage } from "@/lib/product-image-url";

type Seller = { id: string; name: string; slug: string; status: string };
type Product = { id: string; seller_store_id: string; name: string; description: string | null; short_description: string | null; base_price_cents: number; created_at: string; imageUrl?: string };

export default function AdminProductOversight() {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedSeller, setSelectedSeller] = useState<Seller | null>(null);
  const [removing, setRemoving] = useState<Product | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const [{ data: sellerRows, error: sellerError }, { data: productRows, error: productError }] = await Promise.all([
      supabase.from("seller_stores").select("id, name, slug, status").in("status", ["approved", "suspended"]).order("name"),
      supabase.from("products").select("id, seller_store_id, name, description, short_description, base_price_cents, created_at").eq("status", "active").not("seller_store_id", "is", null).order("created_at", { ascending: false }),
    ]);
    const productRowsTyped = (productRows ?? []) as Product[];
    const productIds = productRowsTyped.map((product) => product.id);
    const { data: imageRows, error: imageError } = productIds.length
      ? await supabase.from("product_images").select("product_id, storage_path, is_primary, sort_order").in("product_id", productIds).order("sort_order")
      : { data: [], error: null };
    const imageByProduct = new Map<string, string>();
    for (const image of [...(imageRows ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary))) {
      if (!imageByProduct.has(image.product_id)) imageByProduct.set(image.product_id, isExternalProductImage(image.storage_path) ? image.storage_path : supabase.storage.from("product-images").getPublicUrl(image.storage_path).data.publicUrl);
    }
    setError(sellerError?.message || productError?.message || imageError?.message || "");
    setSellers((sellerRows ?? []) as Seller[]);
    setProducts(productRowsTyped.map((product) => ({ ...product, imageUrl: imageByProduct.get(product.id) })));
    setLoading(false);
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  async function removeProduct() {
    if (!removing || reason.trim().length < 3) { setError("Enter a reason of at least 3 characters."); return; }
    setBusy(true); setError("");
    const { error: resultError } = await createClient().rpc("admin_remove_seller_product", { target_product_id: removing.id, removal_reason: reason.trim() });
    setBusy(false);
    if (resultError) { setError(resultError.message); return; }
    setProducts((current) => current.filter((product) => product.id !== removing.id));
    setRemoving(null); setReason(""); setNotice("Product removed and the seller was notified.");
    window.setTimeout(() => setNotice(""), 3500);
  }

  const sellerProducts = (sellerId: string) => products.filter((product) => product.seller_store_id === sellerId);

  return <section className="rounded-2xl border border-[#e9dfdc] bg-white p-5 sm:p-7">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-[#a85855]">Marketplace control</p><h2 className="mt-2 font-serif text-3xl font-semibold">View uploaded products</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[#756a6d]">Products go live automatically. Open a seller to inspect their active store listings. Removing a product requires a reason and sends that reason to the seller.</p></div><div className="rounded-xl bg-[#faf3f1] px-4 py-3 text-sm font-bold text-[#9b5a57]">{products.length} active product{products.length === 1 ? "" : "s"}</div></div>
    {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
    {loading ? <p className="mt-8 rounded-xl bg-[#faf6f4] p-6 text-center text-sm text-[#756a6d]">Loading seller products…</p> : <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{sellers.map((seller) => { const count = sellerProducts(seller.id).length; return <button key={seller.id} type="button" onClick={() => setSelectedSeller(seller)} className="flex items-center gap-4 rounded-2xl border border-[#eee5e1] p-4 text-left transition hover:border-[#c9827b] hover:bg-[#fffaf8]"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#f5e4e0] text-[#a85855]"><Package size={22} /></span><span className="min-w-0 flex-1"><strong className="block truncate">{seller.name}</strong><span className="mt-1 block text-xs text-[#817679]">{count} active product{count === 1 ? "" : "s"} · {seller.status}</span></span><span className="text-xl text-[#b96c67]">›</span></button>; })}{!sellers.length && <p className="col-span-full rounded-xl bg-[#faf6f4] p-6 text-center text-sm text-[#756a6d]">No active seller stores found.</p>}</div>}

    {selectedSeller && <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-[#211a1d]/60 p-4 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="seller-products-title" onMouseDown={() => setSelectedSeller(null)}><section className="relative max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-[28px] bg-white p-5 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-7" onMouseDown={(event) => event.stopPropagation()}><button type="button" onClick={() => setSelectedSeller(null)} className="absolute right-5 top-5 rounded-full bg-[#f7efed] p-2" aria-label="Close seller products"><X size={18} /></button><p className="text-xs font-bold uppercase tracking-[.18em] text-[#a85855]">Seller catalog</p><h3 id="seller-products-title" className="mt-2 pr-12 font-serif text-3xl font-semibold">{selectedSeller.name}</h3><p className="mt-1 text-sm text-[#756a6d]">Active products currently visible on the storefront</p><div className="mt-6 space-y-3">{sellerProducts(selectedSeller.id).map((product) => <article key={product.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#eee5e1] p-4"><div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#fff0f4]">{product.imageUrl ? <Image src={product.imageUrl} alt={product.name} fill sizes="96px" unoptimized className="object-cover" /> : <Image src="/images/belglow-hero-products.png" alt="" fill sizes="96px" className="scale-150 object-cover" />}</div><div className="min-w-0 flex-1"><p className="font-bold">{product.name}</p><p className="mt-1 text-sm text-[#756a6d]">BZ${(Number(product.base_price_cents) / 100).toFixed(2)} · Added {new Date(product.created_at).toLocaleDateString()}</p><p className="mt-2 text-xs leading-5 text-[#817679]">{product.description || product.short_description || "No description provided."}</p></div><button type="button" onClick={() => { setRemoving(product); setReason(""); setError(""); }} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700"><Trash2 size={14} />Remove</button></article>)}{!sellerProducts(selectedSeller.id).length && <p className="rounded-xl bg-[#faf6f4] p-5 text-center text-sm text-[#756a6d]">This seller has no active products.</p>}</div></section></div>}

    {removing && <div className="fixed inset-0 z-[120] grid place-items-center bg-[#211a1d]/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="remove-product-title"><form onSubmit={(event) => { event.preventDefault(); void removeProduct(); }} className="w-full max-w-lg rounded-[28px] bg-white p-6 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-rose-700">Remove listing</p><h3 id="remove-product-title" className="mt-2 font-serif text-2xl font-semibold">Remove {removing.name}?</h3></div><button type="button" onClick={() => setRemoving(null)} className="rounded-full bg-[#f7efed] p-2" aria-label="Cancel removal"><X size={18} /></button></div><p className="mt-4 text-sm leading-6 text-[#756a6d]">This removes the product from the storefront and sends your explanation to the seller as an in-app notification.</p><label className="mt-5 block text-sm font-semibold">Reason for removal<textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={4} maxLength={1000} required placeholder="Explain which marketplace rule or concern applies…" className="mt-2 w-full rounded-xl border border-[#ddd3d0] p-3 font-normal outline-none focus:border-[#bf6d68]" /></label><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={() => setRemoving(null)} className="rounded-xl border border-[#ddd3d0] px-4 py-2.5 text-sm font-bold">Cancel</button><button type="submit" disabled={busy} className="rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Removing…" : "Remove and notify seller"}</button></div></form></div>}
  </section>;
}
