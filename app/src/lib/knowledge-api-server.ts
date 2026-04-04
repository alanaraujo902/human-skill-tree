/**
 * Server-only: call the Human Skill Tree Knowledge API (Python / LlamaIndex).
 */

export function isKnowledgeApiConfigured(): boolean {
  return Boolean(process.env.KNOWLEDGE_API_URL?.trim());
}

export async function knowledgeApiSearch(
  query: string,
  kbName: string,
  topK: number
): Promise<{ content: string; truncated: boolean } | null> {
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
    return null;
  }

  const data = (await res.json()) as {
    content?: string;
    truncated?: boolean;
  };
  return {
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
