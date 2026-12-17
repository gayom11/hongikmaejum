import { createClient } from "npm:@supabase/supabase-js@2.95.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: cors });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return reply({ code: "method_not_allowed" }, 405);
  try {
    const raw = await request.text();
    if (raw.length > 4096) return reply({ code: "invalid_input" }, 400);
    const body = JSON.parse(raw);
    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const password = body.password;
    if (!/^[a-z0-9_]{4,20}$/.test(id) || name.length < 2 || name.length > 20 ||
      typeof password !== "string" || password.length < 8 || new TextEncoder().encode(password).length > 72) {
      return reply({ code: "invalid_input" }, 400);
    }
    const { data: allowed, error: rateError } = await service.rpc("reserve_hongik_signup");
    if (rateError) return reply({ code: "signup_unavailable" }, 503);
    if (!allowed) return reply({ code: "rate_limited" }, 429);
    const { data, error } = await service.auth.admin.createUser({
      email: id + "@students.hongik.invalid",
      password,
      email_confirm: true,
      user_metadata: { student_name: name },
    });
    if (error) {
      const duplicate = error.code === "email_exists" || error.code === "user_already_exists";
      return reply({ code: duplicate ? "duplicate_id" : "signup_failed" }, duplicate ? 409 : 400);
    }
    if (!data.user) return reply({ code: "signup_failed" }, 500);
    return reply({ ok: true }, 201);
  } catch {
    return reply({ code: "invalid_request" }, 400);
  }
});
