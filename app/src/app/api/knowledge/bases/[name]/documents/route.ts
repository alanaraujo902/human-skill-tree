import {
  isKnowledgeApiConfigured,
  knowledgeApiAddDocuments,
} from "@/lib/knowledge-api-server";
import { requireUserWhenSupabaseConfigured } from "../../../require-kb-user";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ name: string }> }
) {
  const auth = await requireUserWhenSupabaseConfigured();
  if (auth instanceof Response) return auth;

  if (!isKnowledgeApiConfigured()) {
    return Response.json({ error: "Knowledge API is not configured (KNOWLEDGE_API_URL)." }, { status: 503 });
  }

  const { name } = await ctx.params;
  const kbName = decodeURIComponent(name || "").trim();
  if (!kbName) {
    return Response.json({ error: "Missing knowledge base name" }, { status: 400 });
  }

  const formData = await req.formData();
  const upstream = await knowledgeApiAddDocuments(kbName, formData);
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") || "application/json" },
  });
}
