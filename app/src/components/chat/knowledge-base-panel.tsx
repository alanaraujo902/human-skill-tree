"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { showToast } from "@/components/ui/toast";

const LS_PREFIX = "hst-knowledge:";

const KB_FILE_ACCEPT = ".pdf,.txt,.md,.markdown,.doc,.docx";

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

export type KnowledgeBasePrefs = {
  enable: boolean;
  kbName: string;
  topK: number;
};

export function loadKnowledgePrefs(skillSlug: string): KnowledgeBasePrefs {
  if (typeof window === "undefined") {
    return { enable: false, kbName: "", topK: 5 };
  }
  try {
    const raw = localStorage.getItem(`${LS_PREFIX}${skillSlug}`);
    if (!raw) return { enable: false, kbName: "", topK: 5 };
    const j = JSON.parse(raw) as Partial<KnowledgeBasePrefs>;
    return {
      enable: Boolean(j.enable),
      kbName: typeof j.kbName === "string" ? j.kbName : "",
      topK: typeof j.topK === "number" && j.topK >= 1 && j.topK <= 50 ? j.topK : 5,
    };
  } catch {
    return { enable: false, kbName: "", topK: 5 };
  }
}

function saveKnowledgePrefs(skillSlug: string, prefs: KnowledgeBasePrefs) {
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
  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState(false);
  const createFileRef = useRef<HTMLInputElement>(null);
  const createFolderRef = useRef<HTMLInputElement>(null);
  const addFileRef = useRef<HTMLInputElement>(null);
  const addFolderRef = useRef<HTMLInputElement>(null);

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
  };

  const clearAddInputs = () => {
    if (addFileRef.current) addFileRef.current.value = "";
    if (addFolderRef.current) addFolderRef.current.value = "";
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
      fd.append("rag_provider", "llamaindex");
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

  if (!open) return null;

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

        <label className="mb-4 flex cursor-pointer items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={prefs.enable}
            onChange={(e) => updatePrefs({ ...prefs, enable: e.target.checked })}
            disabled={apiUnavailable}
          />
          <span>{t("attachToggle")}</span>
        </label>

        <div className="mb-4">
          <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            {t("selectBase")}
          </label>
          <select
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground"
            value={prefs.kbName}
            onChange={(e) => updatePrefs({ ...prefs, kbName: e.target.value })}
            disabled={loading || rows.length === 0 || apiUnavailable}
          >
            <option value="">{t("none")}</option>
            {rows.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name}
                {r.status && r.status !== "ready" ? ` (${r.status})` : ""}
              </option>
            ))}
          </select>
        </div>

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
            <input
              ref={addFileRef}
              type="file"
              multiple
              accept={KB_FILE_ACCEPT}
              className="mb-2 w-full text-[11px] text-muted-foreground"
            />
            <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
              {t("folderPickerLabel")}
            </label>
            <input
              ref={addFolderRef}
              type="file"
              multiple
              className="mb-2 w-full text-[11px] text-muted-foreground"
              {...{ webkitdirectory: "" }}
            />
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
          <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
            {t("filesPickerLabel")}
          </label>
          <input
            ref={createFileRef}
            type="file"
            multiple
            accept={KB_FILE_ACCEPT}
            className="mb-2 w-full text-[11px] text-muted-foreground"
            disabled={apiUnavailable}
          />
          <label className="mb-1 block text-[10px] font-medium text-muted-foreground">
            {t("folderPickerLabel")}
          </label>
          <input
            ref={createFolderRef}
            type="file"
            multiple
            className="mb-2 w-full text-[11px] text-muted-foreground"
            disabled={apiUnavailable}
            {...{ webkitdirectory: "" }}
          />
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
