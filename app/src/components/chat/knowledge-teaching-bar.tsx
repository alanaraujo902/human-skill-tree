"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { showToast } from "@/components/ui/toast";
import {
  saveKnowledgePrefs,
  type KnowledgeBasePrefs,
} from "./knowledge-base-panel";

type KbRow = { name: string; rag_provider?: string | null; status?: string };

export function KnowledgeTeachingBar({
  skillSlug,
  prefs,
  onPrefsChange,
  useKbThisMessage,
  onUseKbThisMessageChange,
  onOpenFullPanel,
  fullPanelOpen,
  inputsDisabled,
}: {
  skillSlug: string;
  prefs: KnowledgeBasePrefs;
  onPrefsChange: (prefs: KnowledgeBasePrefs) => void;
  useKbThisMessage: boolean;
  onUseKbThisMessageChange: (value: boolean) => void;
  onOpenFullPanel: () => void;
  fullPanelOpen: boolean;
  inputsDisabled?: boolean;
}) {
  const t = useTranslations("knowledge");
  const checkboxId = useId();
  const selectId = useId();
  const [rows, setRows] = useState<KbRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const prevPanelOpen = useRef(fullPanelOpen);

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
        throw new Error(data.error || t("listError"));
      }
      setRows((data.knowledge_bases || []) as KbRow[]);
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
    void refreshList();
  }, [refreshList]);

  useEffect(() => {
    if (prevPanelOpen.current && !fullPanelOpen) {
      void refreshList();
    }
    prevPanelOpen.current = fullPanelOpen;
  }, [fullPanelOpen, refreshList]);

  const pushPrefs = (next: KnowledgeBasePrefs) => {
    saveKnowledgePrefs(skillSlug, next);
    onPrefsChange(next);
  };

  const isManual = prefs.attachMode === "manual";
  const checkboxChecked = isManual
    ? Boolean(useKbThisMessage)
    : prefs.attachMode === "always";

  const handleCheckboxChange = (checked: boolean) => {
    if (isManual) {
      onUseKbThisMessageChange(checked);
      return;
    }
    pushPrefs({
      ...prefs,
      attachMode: checked ? "always" : "off",
    });
  };

  const selectDisabled =
    apiUnavailable || loading || rows.length === 0 || Boolean(inputsDisabled);

  return (
    <>
      <label
        htmlFor={checkboxId}
        className="flex cursor-pointer items-center gap-1 text-[10px] text-muted-foreground sm:text-[11px]"
        title={isManual ? t("useKbThisMessage") : t("barUseKb")}
      >
        <input
          id={checkboxId}
          type="checkbox"
          className="h-3.5 w-3.5 shrink-0 rounded border-border accent-purple-500"
          checked={checkboxChecked}
          onChange={(e) => handleCheckboxChange(e.target.checked)}
          disabled={Boolean(inputsDisabled) || (isManual && !prefs.kbName.trim())}
        />
        <span className="hidden max-w-[7rem] truncate sm:inline">{isManual ? t("useKbThisMessage") : t("barUseKb")}</span>
      </label>

      <div className="flex min-w-0 flex-col gap-0">
        <label htmlFor={selectId} className="sr-only">
          {t("barSelectBase")}
        </label>
        <select
          id={selectId}
          className="max-w-[6.5rem] truncate rounded-md border border-border/80 bg-background/90 px-1.5 py-0.5 text-[10px] text-foreground sm:max-w-[9rem] sm:text-[11px]"
          value={prefs.kbName}
          onChange={(e) => pushPrefs({ ...prefs, kbName: e.target.value })}
          disabled={selectDisabled}
          title={apiUnavailable ? t("apiNotConfiguredTitle") : t("selectBaseHelp")}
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
      </div>

      <button
        type="button"
        onClick={onOpenFullPanel}
        className="shrink-0 rounded-md border border-border/80 bg-background/50 p-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label={t("barOpenSettings")}
        title={t("barOpenSettings")}
      >
        📚
      </button>
    </>
  );
}
