// POST /functions/v1/receipt-confirm
// Saves the user-reviewed OCR result: merchant, header fields and items.
import { adminClient, json, requireUser, userClient } from "../_shared/clients.ts";

const normalize = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const money = (v: unknown) => (typeof v === "number" && isFinite(v) && v >= 0 ? v : null);

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const sb = userClient(req);
  const user = await requireUser(sb);
  if (!user) return json({ error: "unauthorized" }, 401);

  const b = await req.json().catch(() => null);
  if (!b?.receipt_id || typeof b.merchant_name !== "string" || !Array.isArray(b.items)) {
    return json({ error: "bad_request" }, 400);
  }
  if (b.items.length > 300) return json({ error: "too_many_items" }, 400);

  // RLS: only visible (own/household) receipts are returned.
  const { data: receipt } = await sb
    .from("receipts").select("id").eq("id", b.receipt_id).maybeSingle();
  if (!receipt) return json({ error: "not_found" }, 404);

  const items = [];
  for (const i of b.items) {
    const lineTotal = money(i.line_total);
    const discount = money(i.discount_amount ?? 0);
    const qty = typeof i.quantity === "number" && i.quantity > 0 ? i.quantity : null;
    if (lineTotal === null || discount === null || qty === null || !String(i.item_name_raw ?? "").trim()) {
      return json({ error: "invalid_item" }, 400);
    }
    items.push({
      receipt_id: receipt.id,
      item_name_raw: String(i.item_name_raw).trim(),
      item_name_normalized: normalize(String(i.item_name_raw)),
      quantity: qty,
      unit_price: money(i.unit_price),
      discount_amount: discount,
      line_total: lineTotal,
      confidence_score: typeof i.confidence_score === "number" ? Math.min(1, Math.max(0, i.confidence_score)) : null,
      is_user_confirmed: true,
    });
  }

  // Merchants are shared reference data: only the server may create them.
  const admin = adminClient();
  const normalized = normalize(b.merchant_name);
  let { data: merchant } = await admin.from("merchants").select("id")
    .eq("normalized_name", normalized).is("postcode", null).maybeSingle();
  if (!merchant) {
    const ins = await admin.from("merchants")
      .insert({ name: b.merchant_name.trim(), normalized_name: normalized })
      .select("id").single();
    merchant = ins.data;
  }

  const { error: upErr } = await sb.from("receipts").update({
    merchant_id: merchant?.id ?? null,
    receipt_date: b.receipt_date ?? null,
    subtotal: money(b.subtotal),
    gst: money(b.gst),
    total: money(b.total),
    confidence_score: typeof b.confidence_score === "number" ? Math.min(1, Math.max(0, b.confidence_score)) : null,
    ocr_status: "completed",
    verification_status: "confirmed",
  }).eq("id", receipt.id);
  if (upErr) return json({ error: "update_failed" }, 500);

  // Replace items (idempotent re-confirm).
  await sb.from("receipt_items").delete().eq("receipt_id", receipt.id);
  if (items.length) {
    const { error: itemErr } = await sb.from("receipt_items").insert(items);
    if (itemErr) return json({ error: "items_failed" }, 500);
  }
  return json({ receipt_id: receipt.id, status: "confirmed" });
});
