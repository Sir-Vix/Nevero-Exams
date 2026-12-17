import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return Response.json({ error: "Authentication required" }, { status: 401, headers: cors });

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY")!;
    const privateKey = Deno.env.get("VAPID_PRIVATE_KEY")!;
    const subject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@example.com";
    if (!url || !anonKey || !serviceKey || !publicKey || !privateKey) {
      return Response.json({ error: "Push service secrets are not configured" }, { status: 503, headers: cors });
    }

    const authClient = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await authClient.auth.getUser();
    if (authError || !user) return Response.json({ error: "Invalid session" }, { status: 401, headers: cors });

    const adminClient = createClient(url, serviceKey);
    const { data: profile } = await adminClient.from("profiles").select("role").eq("user_id", user.id).single();
    if (profile?.role !== "admin") return Response.json({ error: "Admin permission required" }, { status: 403, headers: cors });

    const payload = await req.json();
    const title = String(payload.title || "Nevero Exams").slice(0, 120);
    const body = String(payload.body || "لديك إشعار جديد").slice(0, 1000);
    const targetIds = Array.isArray(payload.user_ids) ? payload.user_ids.filter((x: unknown) => typeof x === "string") : [];
    const broadcast = payload.broadcast === true;
    if (!broadcast && targetIds.length === 0) return Response.json({ sent: 0, failed: 0 }, { headers: cors });

    let recipientIds = targetIds;
    if (broadcast) {
      const { data: students, error: studentsError } = await adminClient.from("profiles").select("user_id").eq("role", "student");
      if (studentsError) throw studentsError;
      recipientIds = (students || []).map((item) => item.user_id);
    }
    if (recipientIds.length === 0) return Response.json({ sent: 0, failed: 0 }, { headers: cors });
    const { data: rows, error: readError } = await adminClient.from("push_subscriptions").select("subscription,user_id").in("user_id", recipientIds);
    if (readError) throw readError;

    webpush.setVapidDetails(subject, publicKey, privateKey);
    const results = await Promise.all((rows || []).map(async (row) => {
      try {
        await webpush.sendNotification(row.subscription, JSON.stringify({ title, body, url: "/notifications" }));
        return { ok: true };
      } catch (error) {
        const statusCode = (error as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await adminClient.from("push_subscriptions").delete().eq("user_id", row.user_id).contains("subscription", { endpoint: row.subscription.endpoint });
        }
        return { ok: false };
      }
    }));

    return Response.json({ sent: results.filter((x) => x.ok).length, failed: results.filter((x) => !x.ok).length }, { headers: cors });
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 500, headers: cors });
  }
});
