// POST /functions/v1/receipt-upload
// Registers a receipt row and returns a signed Storage upload token.
import { adminClient, json, requireUser, userClient } from "../_shared/clients.ts";

const ALLOWED = new Set(["image/jpeg", "image/png", "application/pdf"]);
const MAX_BYTES = 3 * 1024 * 1024; // app compresses to ~0.4 MB; PDFs are rarely larger
const DAILY_LIMIT = 50; // abuse guard, not a product limit
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/pdf": "pdf",
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const sb = userClient(req);
  const user = await requireUser(sb);
  if (!user) return json({ error: "unauthorized" }, 401);

  const b = await req.json().catch(() => null);
  if (!b || !ALLOWED.has(b.mime_type)) return json({ error: "unsupported_mime_type" }, 400);
  if (!(b.file_size > 0 && b.file_size <= MAX_BYTES)) return json({ error: "invalid_file_size" }, 400);
  const hash: string | null = typeof b.image_hash === "string" && /^[0-9a-f]{64}$/.test(b.image_hash)
    ? b.image_hash
    : null;

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await sb.from("receipts").select("id", { count: "exact", head: true })
    .eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT) return json({ error: "daily_limit_reached" }, 429);

  // Insert through the caller's client: RLS enforces own user_id and household membership.
  const { data: receipt, error } = await sb
    .from("receipts")
    .insert({
      user_id: user.id,
      household_id: b.household_id ?? null,
      image_hash: hash,
      ocr_status: "pending",
    })
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") return json({ error: "duplicate_receipt" }, 409);
    if (error.code === "42501") return json({ error: "forbidden" }, 403);
    return json({ error: "insert_failed" }, 500);
  }

  const path = `${user.id}/${receipt.id}/receipt.${EXT[b.mime_type]}`;
  const { data: signed, error: signErr } = await adminClient()
    .storage.from("receipts")
    .createSignedUploadUrl(path);
  if (signErr || !signed) {
    await sb.from("receipts").delete().eq("id", receipt.id);
    return json({ error: "sign_failed" }, 500);
  }

  await sb.from("receipts").update({ image_path: path }).eq("id", receipt.id);

  return json({
    receipt_id: receipt.id,
    upload_path: path,
    upload_url: signed.signedUrl,
    upload_token: signed.token,
    status: "awaiting_upload",
  });
});
