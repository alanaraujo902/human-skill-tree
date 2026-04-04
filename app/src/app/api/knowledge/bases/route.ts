import {
  isKnowledgeApiConfigured,
  knowledgeApiCreateBase,
  knowledgeApiListBases,
} from "@/lib/knowledge-api-server";
import { requireUserWhenSupabaseConfigured } from "../require-kb-user";

export async function GET() {
  const auth = await requireUserWhenSupabaseConfigured();
  if (auth instanceof Response) return auth;

  if (!isKnowledgeApiConfigured()) {
    return Response.json(
      { error: "Knowledge API is not configured (KNOWLEDGE_API_URL).", knowledge_bases: [] },
      { status: 503 }
    );
  }

  const data = await knowledgeApiListBases();
  if (data === null) {
    return Response.json({ error: "Failed to list knowledge bases" }, { status: 502 });
  }
  return Response.json(data);
}

export async function POST(req: Request) {
  const auth = await requireUserWhenSupabaseConfigured();
  if (auth instanceof Response) return auth;

  if (!isKnowledgeApiConfigured()) {
    return Response.json({ error: "Knowledge API is not configured (KNOWLEDGE_API_URL)." }, { status: 503 });
  }

  const formData = await req.formData();
  const name = formData.get("name");
  if (!name || typeof name !== "string" || !name.trim()) {
    return Response.json({ error: "Missing knowledge base name" }, { status: 400 });
  }

  const upstream = await knowledgeApiCreateBase(formData);
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") || "application/json" },
  });
}
