/**
 * Available AI models for the chat tutor.
 * IDs are official OpenAI Chat Completions model names (see platform.openai.com/docs/models).
 * Remove or rename entries that your account does not expose yet.
 */

export type ModelTier = "fast" | "balanced" | "powerful" | "reasoning";
export type PlanLevel = "free" | "basic" | "pro";

export interface ModelOption {
  id: string;
  label: string;
  description: string;
  tier: ModelTier;
  minPlan: PlanLevel;
}

export const MODELS: ModelOption[] = [
  // ── Fast — Free tier ──
  {
    id: "gpt-5-nano",
    label: "GPT-5 nano",
    description: "Ultra-fast, low cost",
    tier: "fast",
    minPlan: "free",
  },
  {
    id: "gpt-4o-mini",
    label: "GPT-4o mini",
    description: "Fast multimodal",
    tier: "fast",
    minPlan: "free",
  },

  // ── Balanced — Basic tier ──
  {
    id: "gpt-5-mini",
    label: "GPT-5 mini",
    description: "Strong quality / cost",
    tier: "balanced",
    minPlan: "basic",
  },
  {
    id: "gpt-4o",
    label: "GPT-4o",
    description: "Capable multimodal",
    tier: "balanced",
    minPlan: "basic",
  },
  {
    id: "o4-mini",
    label: "o4-mini",
    description: "Reasoning, efficient",
    tier: "balanced",
    minPlan: "basic",
  },

  // ── Powerful — Pro tier ──
  {
    id: "gpt-5",
    label: "GPT-5",
    description: "Flagship general model",
    tier: "powerful",
    minPlan: "pro",
  },
  {
    id: "gpt-5.2",
    label: "GPT-5.2",
    description: "Latest generation (if enabled)",
    tier: "powerful",
    minPlan: "pro",
  },

  // ── Reasoning — Pro tier ──
  {
    id: "o3-mini",
    label: "o3-mini",
    description: "Structured reasoning",
    tier: "reasoning",
    minPlan: "pro",
  },
  {
    id: "o3",
    label: "o3",
    description: "Deep reasoning",
    tier: "reasoning",
    minPlan: "pro",
  },
  {
    id: "o1",
    label: "o1",
    description: "Reasoning-optimized",
    tier: "reasoning",
    minPlan: "pro",
  },
];

export const DEFAULT_MODEL = "gpt-5-nano";

/** Task category labels for model router UI */
export type TaskCategoryLabel = "teaching" | "generation" | "code";
export const TASK_CATEGORIES: Array<{ key: TaskCategoryLabel; label: string }> = [
  { key: "teaching", label: "Teaching (user-selected)" },
  { key: "generation", label: "Generation (auto)" },
  { key: "code", label: "Code (auto)" },
];

const STORAGE_KEY = "selected-model";

export function getSavedModel(): string {
  if (typeof window === "undefined") return DEFAULT_MODEL;
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved && MODELS.some((m) => m.id === saved)) return saved;
  if (saved) localStorage.removeItem(STORAGE_KEY);
  return DEFAULT_MODEL;
}

export function saveModel(modelId: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, modelId);
}

export function getModelById(id: string): ModelOption | undefined {
  return MODELS.find((m) => m.id === id);
}

/** Check if a user's plan can access a model */
export function canAccessModel(modelMinPlan: PlanLevel, userPlan: string): boolean {
  if (userPlan === "admin" || userPlan === "pro") return true;
  if (userPlan === "basic") return modelMinPlan === "free" || modelMinPlan === "basic";
  return modelMinPlan === "free";
}

/** Get all model IDs accessible by a plan */
export function getAccessibleModelIds(plan: string): string[] | null {
  if (plan === "admin" || plan === "pro") return null; // null = all
  return MODELS.filter((m) => canAccessModel(m.minPlan, plan)).map((m) => m.id);
}
