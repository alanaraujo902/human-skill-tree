import { generateText } from "ai";
import { getSkillBySlug } from "@/lib/skills";
import { normalizeLocale, responseLanguageShortInstruction } from "@/lib/ai-locale-prompt";
import {
  getTutorByKey,
  buildTutorPrompt,
  buildSocraticPrompt,
} from "@/lib/tutors";
import { openai } from "@/lib/openai-client";
import { DEFAULT_MODEL } from "@/lib/models";

export async function POST(req: Request) {
  const body = await req.json();
  const { question, tutorKeys, skillSlug, model, locale: rawLocale } = body as {
    question: string;
    tutorKeys: string[];
    skillSlug: string;
    model?: string;
    locale?: string;
  };
  const locale = normalizeLocale(rawLocale);

  if (!question || !tutorKeys?.length || !skillSlug) {
    return new Response("Missing required fields", { status: 400 });
  }

  const skill = getSkillBySlug(skillSlug, locale);
  if (!skill) {
    return new Response("Skill not found", { status: 404 });
  }

  const modelId = model || process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;

  const promises = tutorKeys.map(async (key) => {
    const tutor = getTutorByKey(key);
    if (!tutor) return null;

    const systemParts = [
      buildTutorPrompt(tutor),
      "",
      buildSocraticPrompt(),
      "",
      `You are teaching the skill: "${skill.title}".`,
      "",
      "## Instructions",
      skill.instructions,
      "",
      responseLanguageShortInstruction(locale),
      "Use Markdown formatting. Keep response concise (under 300 words).",
      "Do NOT include any hidden HTML comment tags (no <!--KP:-->, <!--TAUGHT:-->, etc).",
    ];

    const result = await generateText({
      model: openai.chat(modelId),
      system: systemParts.join("\n"),
      prompt: question,
    });

    return {
      tutorKey: tutor.key,
      tutorName: tutor.name,
      tutorEmoji: tutor.emoji,
      content: result.text,
    };
  });

  const results = await Promise.all(promises);
  const responses = results.filter(Boolean);

  return Response.json({ responses });
}
