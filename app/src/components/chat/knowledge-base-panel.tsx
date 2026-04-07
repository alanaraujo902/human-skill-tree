"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { showToast } from "@/components/ui/toast";

const LS_PREFIX = "hst-knowledge:";

const KB_FILE_ACCEPT = ".pdf,.txt,.md,.markdown,.doc,.docx";

/** Must match DeepTutor `get_pipeline` names (see factory.py). */
export const RAG_PROVIDER_CREATE_OPTIONS = [
  { value: "llamaindex", labelKey: "ragProviderLlamaIndex" as const },
  { value: "raganything", labelKey: "ragProviderRagAnything" as const },
];

export type KnowledgeAttachMode = "off" | "always" | "manual";

export type KnowledgeBasePrefs = {
  attachMode: KnowledgeAttachMode;
  kbName: string;
  topK: number;
};

function normalizeLoadedPrefs(raw: unknown): KnowledgeBasePrefs {
  const defaults: KnowledgeBasePrefs = { attachMode: "off", kbName: "", topK: 5 };
  if (!raw || typeof raw !== "object") return defaults;
  const j = raw as Record<string, unknown>;
  let attachMode: KnowledgeAttachMode = "off";
  if (j.attachMode === "always" || j.attachMode === "manual" || j.attachMode === "off") {
    attachMode = j.attachMode;
  } else if (typeof j.enable === "boolean") {
    attachMode = j.enable ? "always" : "off";
  }
  const kbName = typeof j.kbName === "string" ? j.kbName : "";
  const topK =
    typeof j.topK === "number" && j.topK >= 1 && j.topK <= 50 ? j.topK : 5;
  return { attachMode, kbName, topK };
}

function collectFiles(
  fileInput: HTMLInputElement | null,
  folderInput: HTMLInputElement | null
): File[] {
  const out: File[] = [];
  if (fileInput?.files?.length) {
    for (let i = 0; i < fileInput.files.length; i++) {
      out.push(fileInput.files[i]);
    }
  }
  if (folderInput?.files?.length) {
    for (let i = 0; i < folderInput.files.length; i++) {
      out.push(folderInput.files[i]);
    }
  }
  return out;
}

export function loadKnowledgePrefs(skillSlug: string): KnowledgeBasePrefs {
  if (typeof window === "undefined") {
    return { attachMode: "off", kbName: "", topK: 5 };
  }
  try {
    const raw = localStorage.getItem(`${LS_PREFIX}${skillSlug}`);
    if (!raw) return { attachMode: "off", kbName: "", topK: 5 };
    return normalizeLoadedPrefs(JSON.parse(raw));
  } catch {
    return { attachMode: "off", kbName: "", topK: 5 };
  }
}

export function saveKnowledgePrefs(skillSlug: string, prefs: KnowledgeBasePrefs) {
  try {
    localStorage.setItem(`${LS_PREFIX}${skillSlug}`, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

type KbRow = { name: string; rag_provider?: string | null; status?: string };

export function KnowledgeBasePanel({
  skillSlug,
  open,
  onClose,
  onPrefsChange,
}: {
  skillSlug: string;
  open: boolean;
  onClose: () => void;
  onPrefsChange: (prefs: KnowledgeBasePrefs) => void;
}) {
  const t = useTranslations("knowledge");
  const [prefs, setPrefs] = useState<KnowledgeBasePrefs>(() => loadKnowledgePrefs(skillSlug));
  const [rows, setRows] = useState<KbRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createRagProvider, setCreateRagProvider] = useState("llamaindex");
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState(false);
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const createFileRef = useRef<HTMLInputElement>(null);
  const createFolderRef = useRef<HTMLInputElement>(null);
  const addFileRef = useRef<HTMLInputElement>(null);
  const addFolderRef = useRef<HTMLInputElement>(null);
  const [addFileCount, setAddFileCount] = useState(0);
  const [addFolderCount, setAddFolderCount] = useState(0);
  const [createFileCount, setCreateFileCount] = useState(0);
  const [createFolderCount, setCreateFolderCount] = useState(0);

  const refreshList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/knowledge/bases");
      const data = (await res.json()) as { error?: string; knowledge_bases?: KbRow[] };
      if (res.status === 503) {
        setApiUnavailable(true);
        setRows([]);
        return;
      }
      setApiUnavailable(false);
      if (!res.ok) {
        throw new Error(data.error || "List failed");
      }
      const list = (data.knowledge_bases || []) as KbRow[];
      setRows(list);
    } catch (e) {
      setRows([]);
      showToast({
        message: e instanceof Error ? e.message : t("listError"),
        emoji: "⚠️",
        duration: 5000,
      });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (open) {
      refreshList();
      setPrefs(loadKnowledgePrefs(skillSlug));
    }
  }, [open, skillSlug, refreshList]);

  const updatePrefs = (next: KnowledgeBasePrefs) => {
    setPrefs(next);
    saveKnowledgePrefs(skillSlug, next);
    onPrefsChange(next);
  };

  const clearCreateInputs = () => {
    if (createFileRef.current) createFileRef.current.value = "";
    if (createFolderRef.current) createFolderRef.current.value = "";
    setCreateFileCount(0);
    setCreateFolderCount(0);
  };

  const clearAddInputs = () => {
    if (addFileRef.current) addFileRef.current.value = "";
    if (addFolderRef.current) addFolderRef.current.value = "";
    setAddFileCount(0);
    setAddFolderCount(0);
  };

  const handleCreate = async () => {
    const name = createName.trim();
    const files = collectFiles(createFileRef.current, createFolderRef.current);
    if (!name) {
      showToast({ message: t("nameRequired"), emoji: "⚠️", duration: 3000 });
      return;
    }
    if (files.length === 0) {
      showToast({ message: t("filesRequired"), emoji: "⚠️", duration: 3000 });
      return;
    }
    setCreating(true);
    try {
      const fd = new FormData();
      fd.append("name", name);
      fd.append("rag_provider", createRagProvider);
      for (let i = 0; i < files.length; i++) {
        fd.append("files", files[i]);
      }
      const res = await fetch("/api/knowledge/bases", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        let msg = (data.error as string) || t("createError");
        if (data.detail != null) {
          msg = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
        }
        throw new Error(msg);
      }
      showToast({ message: t("createQueued", { name }), emoji: "📚", duration: 5000 });
      setCreateName("");
      clearCreateInputs();
      await refreshList();
    } catch (e) {
      showToast({
        message: e instanceof Error ? e.message : t("createError"),
        emoji: "❌",
        duration: 5000,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleAddToSelected = async () => {
    const kbName = prefs.kbName.trim();
    if (!kbName) {
      showToast({ message: t("selectBaseFirst"), emoji: "⚠️", duration: 3000 });
      return;
    }
    const files = collectFiles(addFileRef.current, addFolderRef.current);
    if (files.length === 0) {
      showToast({ message: t("filesRequired"), emoji: "⚠️", duration: 3000 });
      return;
    }
    setAdding(true);
    try {
      const fd = new FormData();
      for (let i = 0; i < files.length; i++) {
        fd.append("files", files[i]);
      }
      const enc = encodeURIComponent(kbName);
      const res = await fetch(`/api/knowledge/bases/${enc}/documents`, { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        let msg = (data.error as string) || t("addToSelectedError");
        if (data.detail != null) {
          msg = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
        }
        throw new Error(msg);
      }
      showToast({ message: t("addToSelectedQueued", { name: kbName }), emoji: "📚", duration: 5000 });
      clearAddInputs();
      await refreshList();
    } catch (e) {
      showToast({
        message: e instanceof Error ? e.message : t("addToSelectedError"),
        emoji: "❌",
        duration: 5000,
      });
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteBase = async (name: string) => {
    if (!window.confirm(t("deleteBaseConfirm", { name }))) return;
    setDeletingName(name);
    try {
      const enc = encodeURIComponent(name);
      const res = await fetch(`/api/knowledge/bases/${enc}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        let msg = (data.error as string) || t("deleteBaseError");
        if (data.detail != null) {
          msg = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
        }
        throw new Error(msg);
      }
      showToast({ message: t("deleteBaseDone", { name }), emoji: "🗑️", duration: 4000 });
      if (prefs.kbName.trim() === name) {
        updatePrefs({ ...prefs, kbName: "" });
      }
      await refreshList();
    } catch (e) {
      showToast({
        message: e instanceof Error ? e.message : t("deleteBaseError"),
        emoji: "❌",
        duration: 5000,
      });
    } finally {
      setDeletingName(null);
    }
  };

  if (!open) return null;

  const selectedRow = rows.find((r) => r.name === prefs.kbName.trim());
  const selectedNotSearchable =
    Boolean(selectedRow) &&
    selectedRow!.status != null &&
    selectedRow!.status !== "ready";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">{t("title")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {apiUnavailable && (
          <div
            className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-foreground"
            role="alert"
          >
            <p className="font-medium text-amber-200">{t("apiNotConfiguredTitle")}</p>
            <p className="mt-1 text-muted-foreground">{t("apiNotConfiguredBody")}</p>
            <p className="mt-1 text-muted-foreground">{t("apiNotConfiguredDocker")}</p>
          </div>
        )}

        <p className="mb-4 text-[11px] leading-relaxed text-muted-foreground">{t("hint")}</p>

        <fieldset className="mb-4" disabled={apiUnavailable}>
          <legend className="mb-2 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("whenToUseEmbeddings")}
          </legend>
          <div className="flex flex-col gap-2 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name={`attach-${skillSlug}`}
                checked={prefs.attachMode === "off"}
                onChange={() => updatePrefs({ ...prefs, attachMode: "off" })}
              />
              <span>{t("attachModeOff")}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name={`attach-${skillSlug}`}
                checked={prefs.attachMode === "always"}
                onChange={() => updatePrefs({ ...prefs, attachMode: "always" })}
              />
              <span>{t("attachModeAlways")}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name={`attach-${skillSlug}`}
                checked={prefs.attachMode === "manual"}
                onChange={() => updatePrefs({ ...prefs, attachMode: "manual" })}
              />
              <span>{t("attachModeManual")}</span>
            </label>
          </div>
        </fieldset>

        <div className="mb-4">
          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("selectBase")}
          </label>
          <p className="mb-2 text-[10px] leading-relaxed text-muted-foreground">{t("selectBaseHelp")}</p>
          <select
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
            value={prefs.kbName}
            onChange={(e) => updatePrefs({ ...prefs, kbName: e.target.value })}
            disabled={loading || rows.length === 0 || apiUnavailable}
          >
            <option value="">{t("none")}</option>
            {rows.map((r) => {
              const provider =
                (r.rag_provider && String(r.rag_provider).trim()) || "llamaindex";
              const status =
                r.status && r.status !== "ready" ? r.status : t("statusReady");
              return (
                <option key={r.name} value={r.name}>
                  {t("kbOptionLabel", { name: r.name, provider, status })}
                </option>
              );
            })}
          </select>
          {selectedNotSearchable && (
            <p
              className="mt-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-1.5 text-[10px] text-amber-100/90"
              role="status"
            >
              {t("searchNotReadyHint")}
            </p>
          )}
        </div>

        {rows.length > 0 && !apiUnavailable && (
          <div className="mb-4">
            <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {t("basesListTitle")}
            </p>
            <p className="mb-2 text-[10px] leading-relaxed text-muted-foreground">{t("basesListHint")}</p>
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border bg-background/50 p-1">
              {rows.map((r) => {
                const provider =
                  (r.rag_provider && String(r.rag_provider).trim()) || "llamaindex";
                const status =
                  r.status && r.status !== "ready" ? r.status : t("statusReady");
                const busy = deletingName === r.name;
                return (
                  <li
                    key={r.name}
                    className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[11px] hover:bg-accent/40"
                  >
                    <span className="min-w-0 truncate text-foreground" title={r.name}>
                      {t("kbOptionLabel", { name: r.name, provider, status })}
                    </span>
                    <button
                      type="button"
                      disabled={busy || loading}
                      onClick={() => handleDeleteBase(r.name)}
                      className="shrink-0 rounded px-2 py-0.5 text-[10px] font-medium text-red-400 hover:bg-red-500/15 hover:text-red-300 disabled:opacity-40"
                    >
                      {busy ? t("deletingBase") : t("deleteBaseButton")}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div className="mb-6">
          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("topK")}
          </label>
          <input
            type="number"
            min={1}
            max={50}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
            value={prefs.topK}
            onChange={(e) =>
              updatePrefs({ ...prefs, topK: Math.min(50, Math.max(1, Number(e.target.value) || 5)) })
            }
            disabled={apiUnavailable}
          />
        </div>

        {prefs.kbName.trim() !== "" && !apiUnavailable && (
          <div className="mb-6 border-t border-border pt-4">
            <h3 className="mb-1 text-[11px] font-semibold text-foreground">{t("addToSelectedTitle")}</h3>
            <p className="mb-2 text-[10px] leading-relaxed text-muted-foreground">{t("addToSelectedHint")}</p>
            <p className="mb-2 text-[10px] text-muted-foreground">{t("filePickerHint")}</p>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
              {t("filesPickerLabel")}
            </label>
            <input ref={addFileRef} type="file" multiple accept={KB_FILE_ACCEPT} className="hidden" onChange={(e) => setAddFileCount(e.target.files?.length ?? 0)} />
            <button type="button" onClick={() => addFileRef.current?.click()} className="mb-2 flex w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left text-[11px] text-muted-foreground hover:bg-accent transition-colors">
              <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              {addFileCount > 0 ? `${addFileCount} arquivo${addFileCount > 1 ? "s" : ""} selecionado${addFileCount > 1 ? "s" : ""}` : t("filesPickerLabel")}
            </button>
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
              {t("folderPickerLabel")}
            </label>
            <input ref={addFolderRef} type="file" multiple className="hidden" onChange={(e) => setAddFolderCount(e.target.files?.length ?? 0)} {...{ webkitdirectory: "" }} />
            <button type="button" onClick={() => addFolderRef.current?.click()} className="mb-2 flex w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left text-[11px] text-muted-foreground hover:bg-accent transition-colors">
              <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              {addFolderCount > 0 ? `${addFolderCount} arquivo${addFolderCount > 1 ? "s" : ""} da pasta` : t("folderPickerLabel")}
            </button>
            <p className="mb-2 text-[10px] italic text-muted-foreground">{t("folderSizeNote")}</p>
            <button
              type="button"
              disabled={adding}
              onClick={handleAddToSelected}
              className="w-full rounded-lg bg-sky-600 py-2 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {adding ? t("adding") : t("addToSelectedButton")}
            </button>
          </div>
        )}

        <div className="border-t border-border pt-4">
          <h3 className="mb-1 text-[11px] font-semibold text-foreground">{t("createNew")}</h3>
          <p className="mb-2 text-[10px] text-muted-foreground">{t("filePickerHint")}</p>
          <input
            type="text"
            placeholder={t("namePlaceholder")}
            className="mb-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            disabled={apiUnavailable}
          />
          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("ragProviderLabel")}
          </label>
          <select
            className="mb-2 w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
            value={createRagProvider}
            onChange={(e) => setCreateRagProvider(e.target.value)}
            disabled={apiUnavailable}
          >
            {RAG_PROVIDER_CREATE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
          <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
            {t("filesPickerLabel")}
          </label>
          <input ref={createFileRef} type="file" multiple accept={KB_FILE_ACCEPT} className="hidden" disabled={apiUnavailable} onChange={(e) => setCreateFileCount(e.target.files?.length ?? 0)} />
          <button type="button" onClick={() => createFileRef.current?.click()} disabled={apiUnavailable} className="mb-2 flex w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left text-[11px] text-muted-foreground hover:bg-accent transition-colors disabled:opacity-50">
            <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            {createFileCount > 0 ? `${createFileCount} arquivo${createFileCount > 1 ? "s" : ""} selecionado${createFileCount > 1 ? "s" : ""}` : t("filesPickerLabel")}
          </button>
          <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
            {t("folderPickerLabel")}
          </label>
          <input ref={createFolderRef} type="file" multiple className="hidden" disabled={apiUnavailable} onChange={(e) => setCreateFolderCount(e.target.files?.length ?? 0)} {...{ webkitdirectory: "" }} />
          <button type="button" onClick={() => createFolderRef.current?.click()} disabled={apiUnavailable} className="mb-2 flex w-full items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left text-[11px] text-muted-foreground hover:bg-accent transition-colors disabled:opacity-50">
            <svg className="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
            {createFolderCount > 0 ? `${createFolderCount} arquivo${createFolderCount > 1 ? "s" : ""} da pasta` : t("folderPickerLabel")}
          </button>
          <p className="mb-2 text-[10px] italic text-muted-foreground">{t("folderSizeNote")}</p>
          <button
            type="button"
            disabled={creating || apiUnavailable}
            onClick={handleCreate}
            className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {creating ? t("creating") : t("createButton")}
          </button>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-4 py-1.5 text-xs text-foreground hover:bg-accent"
          >
            {t("done")}
          </button>
        </div>
      </div>
    </div>
  );
}
