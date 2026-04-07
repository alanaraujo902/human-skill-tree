import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function requireUserWhenSupabaseConfigured(): Promise<{ ok: true } | Response> {
  const isDev = process.env.NODE_ENV === "development";
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || isDev) return { ok: true };

  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) return { ok: true };

  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll() {
          /* read-only */
        },
      },
    });
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Please sign in to manage knowledge bases." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch {
    return new Response(JSON.stringify({ error: "Auth check failed" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  return { ok: true };
}
