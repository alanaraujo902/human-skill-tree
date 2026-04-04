/**
 * Server-only: call the Human Skill Tree Knowledge API (Python / LlamaIndex).
 */

export function isKnowledgeApiConfigured(): boolean {
  return Boolean(process.env.KNOWLEDGE_API_URL?.trim());
}

export type KnowledgeApiSearchResult =
  | { ok: true; content: string; truncated: boolean }
  | { ok: false; status: number; message: string };

function parseKnowledgeApiErrorBody(errText: string): string {
  const trimmed = errText.trim();
  if (!trimmed) return "Request failed (empty response body)";
  try {
    const j = JSON.parse(trimmed) as { detail?: unknown };
    const d = j.detail;
    if (typeof d === "string") return d;
    if (Array.isArray(d)) {
      const parts = d.map((x) => (typeof x === "object" && x && "msg" in x ? String((x as { msg: unknown }).msg) : String(x)));
      return parts.join("; ") || trimmed.slice(0, 800);
    }
  } catch {
    /* not JSON */
  }
  return trimmed.slice(0, 800);
}

export async function knowledgeApiSearch(
  query: string,
  kbName: string,
  topK: number
): Promise<KnowledgeApiSearchResult | null> {
  const base = process.env.KNOWLEDGE_API_URL?.trim()?.replace(/\/$/, "");
  if (!base) return null;

  const secret = process.env.KNOWLEDGE_API_SECRET?.trim();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (secret) headers["X-Knowledge-API-Secret"] = secret;

  const res = await fetch(`${base}/search`, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, kb_name: kbName, top_k: topK }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error("[knowledge-api] search failed", res.status, errText);
    return {
      ok: false,
      status: res.status,
      message: parseKnowledgeApiErrorBody(errText),
    };
  }

  const data = (await res.json()) as {
    content?: string;
    truncated?: boolean;
  };
  return {
    ok: true,
    content: typeof data.content === "string" ? data.content : "",
    truncated: Boolean(data.truncated),
  };
}

export async function knowledgeApiListBases(): Promise<unknown> {
  const base = process.env.KNOWLEDGE_API_URL?.trim()?.replace(/\/$/, "");
  if (!base) return null;

  const secret = process.env.KNOWLEDGE_API_SECRET?.trim();
  const headers: Record<string, string> = {};
  if (secret) headers["X-Knowledge-API-Secret"] = secret;

  const res = await fetch(`${base}/knowledge-bases`, { headers });
  if (!res.ok) {
    console.error("[knowledge-api] list failed", res.status, await res.text().catch(() => ""));
    return null;
  }
  return res.json();
}

export async function knowledgeApiCreateBase(formData: FormData): Promise<Response> {
  const base = process.env.KNOWLEDGE_API_URL?.trim()?.replace(/\/$/, "");
  if (!base) {
    return new Response(JSON.stringify({ error: "Knowledge API not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const secret = process.env.KNOWLEDGE_API_SECRET?.trim();
  const headers: Record<string, string> = {};
  if (secret) headers["X-Knowledge-API-Secret"] = secret;

  return fetch(`${base}/knowledge-bases`, {
    method: "POST",
    headers,
    body: formData,
  });
}

export async function knowledgeApiAddDocuments(kbName: string, formData: FormData): Promise<Response> {
  const base = process.env.KNOWLEDGE_API_URL?.trim()?.replace(/\/$/, "");
  if (!base) {
    return new Response(JSON.stringify({ error: "Knowledge API not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const secret = process.env.KNOWLEDGE_API_SECRET?.trim();
  const headers: Record<string, string> = {};
  if (secret) headers["X-Knowledge-API-Secret"] = secret;

  const enc = encodeURIComponent(kbName);
  return fetch(`${base}/knowledge-bases/${enc}/documents`, {
    method: "POST",
    headers,
    body: formData,
  });
}

export async function knowledgeApiDeleteBase(kbName: string): Promise<Response> {
  const base = process.env.KNOWLEDGE_API_URL?.trim()?.replace(/\/$/, "");
  if (!base) {
    return new Response(JSON.stringify({ error: "Knowledge API not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const secret = process.env.KNOWLEDGE_API_SECRET?.trim();
  const headers: Record<string, string> = {};
  if (secret) headers["X-Knowledge-API-Secret"] = secret;

  const enc = encodeURIComponent(kbName);
  return fetch(`${base}/knowledge-bases/${enc}`, {
    method: "DELETE",
    headers,
  });
}
