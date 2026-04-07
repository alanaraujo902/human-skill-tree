import { routing } from "@/i18n/routing";

const allowedLocales = new Set(routing.locales);

/**
 * API body locale — defaults to English when missing or invalid.
 */
export function normalizeLocale(raw: unknown): string {
  if (typeof raw !== "string") return "en";
  return allowedLocales.has(raw as (typeof routing.locales)[number]) ? raw : "en";
}

/**
 * System-prompt lines for response language. When UI is pt-BR, the model must
 * answer in Portuguese regardless of the user's message language.
 */
export function responseLanguageSystemLines(locale: string): string[] {
  if (locale === "pt") {
    return [
      "Responda sempre em português do Brasil (pt-BR), em todas as partes da mensagem visível ao usuário.",
      "Inclua também comentários HTML ocultos (por exemplo <!--KP:-->, <!--TAUGHT:-->, <!--STAGE:-->) em português quando fizer sentido, alinhados ao idioma da resposta.",
      "Se o usuário escrever em outro idioma, continue respondendo em português, salvo se pedirem explicitamente outro idioma.",
    ];
  }
  return [
    "Respond in the same language the user uses. If the user writes in Chinese, respond in Chinese. If in English, respond in English. If in Japanese, respond in Japanese.",
  ];
}

export function responseLanguageSystemBlock(locale: string): string {
  return responseLanguageSystemLines(locale).join("\n");
}

/** Short line for prompts that only need one sentence (compare, grade, etc.). */
export function responseLanguageShortInstruction(locale: string): string {
  if (locale === "pt") {
    return "Always respond in Brazilian Portuguese (pt-BR), unless the user explicitly asks for another language.";
  }
  return "Respond in the same language the user uses.";
}

/** Social / diary generation: override summary-language mirroring when pt. */
export function socialLanguageInstruction(locale: string): string {
  if (locale === "pt") {
    return "Write all group chat messages and the diary entry in Brazilian Portuguese (pt-BR).";
  }
  return "Use the same language as the session summary. If the summary is in Chinese, write in Chinese; if in Japanese, in Japanese; if in English, in English.";
}

/** Slide deck JSON: language for titles, body, notes, quiz. */
export function slidesLanguageRule(locale: string): string {
  if (locale === "pt") {
    return "Write all slide titles, body content, speaker notes, and quiz text in Brazilian Portuguese (pt-BR).";
  }
  return "Use the same language as the topic/context. If Chinese, write in Chinese; if Japanese, in Japanese; if English, in English.";
}

/** Course outline / parse JSON language. */
export function outlineLanguageRule(locale: string): string {
  if (locale === "pt") {
    return "Write title, summary, outline sections, quiz questions, and suggested knowledge points in Brazilian Portuguese (pt-BR). If the source document is another language, you may keep technical terms from the source when needed.";
  }
  return "Use the same language as the document content.";
}

/** Simulation HTML: visible UI strings. */
export function simulationUiLanguageRule(locale: string): string {
  if (locale === "pt") {
    return "All user-visible UI text (titles, instructions, buttons, labels) must be in Brazilian Portuguese (pt-BR).";
  }
  return "Prefer the same language as the topic for UI labels; use English if the topic is in English.";
}
