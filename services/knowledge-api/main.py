"""
Minimal FastAPI service for Human Skill Tree: list/create KBs and RAG search
using DeepTutor's LlamaIndex pipeline (PYTHONPATH must include DeepTutor).
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[2]
_DEEPTUTOR_ROOT = _REPO_ROOT / "DeepTutor"

if _DEEPTUTOR_ROOT.is_dir() and str(_DEEPTUTOR_ROOT) not in sys.path:
    sys.path.insert(0, str(_DEEPTUTOR_ROOT))

os.chdir(_DEEPTUTOR_ROOT)
os.environ.setdefault("RAG_PROVIDER", "llamaindex")

from dotenv import load_dotenv

load_dotenv(_DEEPTUTOR_ROOT / "DeepTutor.env", override=False)
load_dotenv(_REPO_ROOT / ".env", override=False)
load_dotenv(_DEEPTUTOR_ROOT / ".env", override=False)

from fastapi import BackgroundTasks, Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field

from src.api.utils.task_id_manager import TaskIDManager
from src.knowledge.add_documents import DocumentAdder
from src.knowledge.initializer import KnowledgeBaseInitializer
from src.knowledge.manager import KnowledgeBaseManager
from src.knowledge.progress_tracker import ProgressStage, ProgressTracker
from src.services.llm import get_llm_config
from src.tools.rag_tool import rag_search

KB_BASE_DIR = Path(os.environ.get("KNOWLEDGE_BASE_DIR", str(_REPO_ROOT / "data" / "knowledge_bases")))
API_SECRET = os.environ.get("KNOWLEDGE_API_SECRET", "").strip()

app = FastAPI(title="Human Skill Tree Knowledge API", version="1.0.0")


def _kb_index_storage_dir(kb_dir: Path) -> Path:
    """Match add_documents: llamaindex -> llamaindex_storage, else rag_storage."""
    meta_path = kb_dir / "metadata.json"
    rag_provider = "llamaindex"
    if meta_path.exists():
        try:
            with open(meta_path, encoding="utf-8") as f:
                rag_provider = json.load(f).get("rag_provider") or "llamaindex"
        except Exception:
            pass
    if rag_provider == "llamaindex":
        return kb_dir / "llamaindex_storage"
    return kb_dir / "rag_storage"


def _storage_dir_has_index(p: Path) -> bool:
    if not p.is_dir():
        return False
    try:
        return any(p.iterdir())
    except OSError:
        return False


def _pick_nonempty_storage(kb_dir: Path) -> Path | None:
    """
    Prefer metadata-indicated folder, then the other standard location.
    Fixes mismatch when metadata says llamaindex but index lives in rag_storage (or vice versa).
    """
    li = kb_dir / "llamaindex_storage"
    rag = kb_dir / "rag_storage"
    preferred = _kb_index_storage_dir(kb_dir)
    alternate = rag if preferred == li else li
    if _storage_dir_has_index(preferred):
        return preferred
    if _storage_dir_has_index(alternate):
        return alternate
    return None


def verify_secret(request: Request) -> None:
    if not API_SECRET:
        return
    sent = request.headers.get("x-knowledge-api-secret", "")
    if sent != API_SECRET:
        raise HTTPException(status_code=401, detail="Invalid or missing X-Knowledge-API-Secret")


async def run_initialization_task(initializer: KnowledgeBaseInitializer) -> None:
    task_manager = TaskIDManager.get_instance()
    task_id = task_manager.generate_task_id("kb_init", initializer.kb_name)
    manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
    kb_dir = initializer.kb_dir
    try:
        if not initializer.progress_tracker:
            initializer.progress_tracker = ProgressTracker(initializer.kb_name, initializer.base_dir)

        initializer.progress_tracker.task_id = task_id
        await initializer.process_documents()

        storage = _pick_nonempty_storage(kb_dir)
        if storage is None:
            err_detail = (
                "Indexing did not produce a vector store (llamaindex_storage and rag_storage are empty). "
                "Check EMBEDDING_API_KEY, EMBEDDING_HOST, and supported document types; see kb-api logs."
            )
            task_manager.update_task_status(task_id, "error", error=err_detail)
            initializer.progress_tracker.update(
                ProgressStage.ERROR,
                err_detail,
                error=err_detail,
            )
            manager.update_kb_status(
                name=initializer.kb_name,
                status="error",
                progress={
                    "stage": "error",
                    "message": err_detail,
                    "error": err_detail,
                    "percent": 0,
                    "current": 0,
                    "total": 0,
                },
            )
            return

        initializer.extract_numbered_items()
        initializer.progress_tracker.update(
            ProgressStage.COMPLETED, "Knowledge base initialization complete!", current=1, total=1
        )
        task_manager.update_task_status(task_id, "completed")
    except Exception as e:
        task_manager.update_task_status(task_id, "error", error=str(e))
        if initializer.progress_tracker:
            initializer.progress_tracker.update(
                ProgressStage.ERROR, f"Initialization failed: {e}", error=str(e)
            )


async def run_incremental_add_task(
    kb_name: str,
    tmp_dir: str,
    temp_paths: list[str],
    api_key: str | None,
    base_url: str | None,
) -> None:
    task_manager = TaskIDManager.get_instance()
    task_id = task_manager.generate_task_id("kb_add", kb_name)
    manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
    progress_tracker = ProgressTracker(kb_name, KB_BASE_DIR)
    progress_tracker.task_id = task_id
    try:
        adder = DocumentAdder(
            kb_name=kb_name,
            base_dir=str(KB_BASE_DIR),
            api_key=api_key,
            base_url=base_url,
            progress_tracker=progress_tracker,
        )
        new_files = adder.add_documents(temp_paths, allow_duplicates=False)
        if not new_files:
            manager.update_kb_status(
                name=kb_name,
                status="ready",
                progress={
                    "stage": "idle",
                    "message": "No new documents to index (duplicates or skipped).",
                    "percent": 100,
                    "current": 0,
                    "total": 0,
                },
            )
            task_manager.update_task_status(task_id, "completed")
            return

        manager.update_kb_status(
            name=kb_name,
            status="processing",
            progress={
                "stage": "processing_documents",
                "message": f"Indexing {len(new_files)} new file(s)...",
                "percent": 0,
                "current": 0,
                "total": len(new_files),
            },
        )
        progress_tracker.update(
            ProgressStage.PROCESSING_DOCUMENTS,
            f"Processing {len(new_files)} new file(s)...",
            current=0,
            total=len(new_files),
        )
        await adder.process_new_documents(new_files)
        kb_path = KB_BASE_DIR / kb_name
        if _pick_nonempty_storage(kb_path) is None:
            err_detail = (
                "Incremental indexing did not produce a vector store. "
                "Check EMBEDDING_API_KEY and kb-api logs."
            )
            task_manager.update_task_status(task_id, "error", error=err_detail)
            progress_tracker.update(ProgressStage.ERROR, err_detail, error=err_detail)
            manager.update_kb_status(
                name=kb_name,
                status="error",
                progress={
                    "stage": "error",
                    "message": err_detail,
                    "error": err_detail,
                },
            )
            return

        progress_tracker.update(
            ProgressStage.COMPLETED, "Incremental indexing complete!", current=1, total=1
        )
        manager.update_kb_status(
            name=kb_name,
            status="ready",
            progress={
                "stage": "completed",
                "message": "Knowledge base updated.",
                "percent": 100,
                "current": len(new_files),
                "total": len(new_files),
            },
        )
        task_manager.update_task_status(task_id, "completed")
    except Exception as e:
        task_manager.update_task_status(task_id, "error", error=str(e))
        progress_tracker.update(ProgressStage.ERROR, f"Add documents failed: {e}", error=str(e))
        manager.update_kb_status(
            name=kb_name,
            status="error",
            progress={
                "stage": "error",
                "message": str(e),
                "error": str(e),
            },
        )
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def _llm_creds() -> tuple[str | None, str | None]:
    try:
        cfg = get_llm_config()
        return cfg.api_key, cfg.base_url
    except Exception:
        return None, None


@app.get("/health")
def health():
    return {"status": "ok", "kb_base_dir": str(KB_BASE_DIR)}


def _fix_legacy_rag_provider_metadata(kb_dir: Path) -> None:
    """Older Human Skill Tree builds sent rag_provider=legacy, which is not a DeepTutor pipeline name."""
    meta = kb_dir / "metadata.json"
    if not meta.is_file():
        return
    try:
        with open(meta, encoding="utf-8") as f:
            data = json.load(f)
        if data.get("rag_provider") != "legacy":
            return
        data["rag_provider"] = "raganything"
        with open(meta, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
    except Exception:
        pass


class SearchBody(BaseModel):
    query: str = Field(..., min_length=1)
    kb_name: str = Field(..., min_length=1)
    top_k: int = Field(5, ge=1, le=50)


@app.post("/search", dependencies=[Depends(verify_secret)])
async def search(body: SearchBody):
    KB_BASE_DIR.mkdir(parents=True, exist_ok=True)
    kb_key = body.kb_name.strip()
    if not kb_key:
        raise HTTPException(status_code=400, detail="kb_name is required")
    kb_dir = KB_BASE_DIR / kb_key
    if not kb_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_key}' not found")
    storage = _pick_nonempty_storage(kb_dir)
    if storage is None:
        li = kb_dir / "llamaindex_storage"
        rag = kb_dir / "rag_storage"
        li_state = "has files" if _storage_dir_has_index(li) else ("missing" if not li.is_dir() else "empty")
        rag_state = "has files" if _storage_dir_has_index(rag) else ("missing" if not rag.is_dir() else "empty")
        hint = (
            f"Knowledge base '{kb_key}' has no index files yet (still processing, failed, or wrong provider). "
            f"llamaindex_storage: {li_state}; rag_storage: {rag_state}. "
            f"Wait until the UI shows status 'ready', or recreate the base."
        )
        try:
            manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
            st = manager.get_kb_status(kb_key)
            if st:
                prog = st.get("progress") or {}
                msg = prog.get("message") or st.get("status")
                if msg:
                    hint += f" Server status: {msg}."
        except Exception:
            pass
        raise HTTPException(status_code=400, detail=hint)
    _fix_legacy_rag_provider_metadata(kb_dir)
    try:
        result = await rag_search(
            query=body.query,
            kb_name=kb_key,
            mode="naive",
            kb_base_dir=str(KB_BASE_DIR),
            top_k=body.top_k,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
    content = result.get("content") or result.get("answer") or ""
    max_chars = int(os.environ.get("KNOWLEDGE_RAG_MAX_CHARS", "12000"))
    truncated = False
    if len(content) > max_chars:
        content = content[:max_chars] + "\n\n[Context truncated]"
        truncated = True
    return {
        "query": body.query,
        "kb_name": kb_key,
        "content": content,
        "provider": result.get("provider"),
        "truncated": truncated,
    }


@app.get("/knowledge-bases", dependencies=[Depends(verify_secret)])
def list_knowledge_bases():
    KB_BASE_DIR.mkdir(parents=True, exist_ok=True)
    manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
    names = manager.list_knowledge_bases()
    items = []
    for name in names:
        meta_path = KB_BASE_DIR / name / "metadata.json"
        rag_provider = None
        if meta_path.exists():
            try:
                with open(meta_path, encoding="utf-8") as f:
                    rag_provider = json.load(f).get("rag_provider")
            except Exception:
                pass
        st = manager.get_kb_status(name)
        items.append(
            {
                "name": name,
                "rag_provider": rag_provider,
                "status": st.get("status") if st else "unknown",
                "progress": st.get("progress") if st else None,
            }
        )
    return {"knowledge_bases": items}


@app.post("/knowledge-bases", dependencies=[Depends(verify_secret)])
async def create_knowledge_base(
    background_tasks: BackgroundTasks,
    name: str = Form(...),
    files: list[UploadFile] = File(...),
    rag_provider: str = Form("llamaindex"),
):
    if not name.strip():
        raise HTTPException(status_code=400, detail="name is required")
    KB_BASE_DIR.mkdir(parents=True, exist_ok=True)
    manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
    if name in manager.list_knowledge_bases():
        raise HTTPException(status_code=400, detail=f"Knowledge base '{name}' already exists")
    if not files:
        raise HTTPException(status_code=400, detail="At least one file is required")

    api_key, base_url = _llm_creds()

    manager.update_kb_status(
        name=name,
        status="initializing",
        progress={
            "stage": "initializing",
            "message": "Initializing knowledge base...",
            "percent": 0,
            "current": 0,
            "total": len(files),
        },
    )
    manager.config = manager._load_config()
    if name in manager.config.get("knowledge_bases", {}):
        manager.config["knowledge_bases"][name]["rag_provider"] = rag_provider
        manager._save_config()

    progress_tracker = ProgressTracker(name, KB_BASE_DIR)
    initializer = KnowledgeBaseInitializer(
        kb_name=name,
        base_dir=str(KB_BASE_DIR),
        api_key=api_key,
        base_url=base_url,
        progress_tracker=progress_tracker,
        rag_provider=rag_provider,
    )
    initializer.create_directory_structure()

    manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
    if name not in manager.list_knowledge_bases():
        initializer._register_to_config()

    uploaded_files = []
    for file in files:
        if not file.filename:
            continue
        dest = initializer.raw_dir / Path(file.filename).name
        with open(dest, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        uploaded_files.append(file.filename)

    if not uploaded_files:
        shutil.rmtree(initializer.kb_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="No valid files uploaded")

    progress_tracker.update(
        ProgressStage.PROCESSING_DOCUMENTS,
        f"Saved {len(uploaded_files)} files, preparing to process...",
        current=0,
        total=len(uploaded_files),
    )
    background_tasks.add_task(run_initialization_task, initializer)
    return {
        "message": f"Knowledge base '{name}' created. Processing {len(uploaded_files)} files in background.",
        "name": name,
        "files": uploaded_files,
    }


def _resolve_kb_dir(kb_key: str) -> Path:
    """Return resolved KB directory under KB_BASE_DIR, or raise HTTPException."""
    if not kb_key or kb_key in (".", ".."):
        raise HTTPException(status_code=400, detail="Invalid knowledge base name")
    if "/" in kb_key or "\\" in kb_key or ".." in kb_key:
        raise HTTPException(status_code=400, detail="Invalid knowledge base name")
    base_resolved = KB_BASE_DIR.resolve()
    kb_dir = (KB_BASE_DIR / kb_key).resolve()
    try:
        kb_dir.relative_to(base_resolved)
    except ValueError as e:
        raise HTTPException(status_code=400, detail="Invalid knowledge base name") from e
    return kb_dir


@app.delete("/knowledge-bases/{name}", dependencies=[Depends(verify_secret)])
def delete_knowledge_base(name: str):
    kb_key = name.strip()
    kb_dir = _resolve_kb_dir(kb_key)
    if not kb_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_key}' not found")
    try:
        shutil.rmtree(kb_dir)
    except OSError as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
    try:
        manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
        manager.config = manager._load_config()
        kbs = manager.config.get("knowledge_bases", {})
        if kb_key in kbs:
            del kbs[kb_key]
            manager._save_config()
    except Exception:
        pass
    return {"message": f"Knowledge base '{kb_key}' deleted.", "name": kb_key}


@app.post("/knowledge-bases/{name}/documents", dependencies=[Depends(verify_secret)])
async def add_documents_to_knowledge_base(
    background_tasks: BackgroundTasks,
    name: str,
    files: list[UploadFile] = File(...),
):
    kb_key = name.strip()
    if not kb_key:
        raise HTTPException(status_code=400, detail="name is required")
    KB_BASE_DIR.mkdir(parents=True, exist_ok=True)
    manager = KnowledgeBaseManager(base_dir=str(KB_BASE_DIR))
    if kb_key not in manager.list_knowledge_bases():
        raise HTTPException(status_code=404, detail=f"Knowledge base '{kb_key}' not found")
    kb_dir = KB_BASE_DIR / kb_key
    meta_path = kb_dir / "metadata.json"
    rag_provider = "llamaindex"
    if meta_path.exists():
        try:
            with open(meta_path, encoding="utf-8") as f:
                rag_provider = json.load(f).get("rag_provider") or "llamaindex"
        except Exception:
            pass
    if rag_provider == "llamaindex":
        storage = kb_dir / "llamaindex_storage"
    else:
        storage = kb_dir / "rag_storage"
    if not storage.is_dir() or not any(storage.iterdir()):
        raise HTTPException(
            status_code=400,
            detail="Knowledge base index is not ready yet; wait for initial indexing to finish.",
        )
    if not files:
        raise HTTPException(status_code=400, detail="At least one file is required")

    tmp_dir = tempfile.mkdtemp(prefix="hst_kb_add_")
    temp_paths: list[str] = []
    uploaded_names: list[str] = []
    try:
        for i, file in enumerate(files):
            if not file.filename:
                continue
            base = Path(file.filename).name
            if not base or base in (".", ".."):
                continue
            dest = Path(tmp_dir) / f"{i}_{base}"
            with open(dest, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)
            temp_paths.append(str(dest))
            uploaded_names.append(base)
    except Exception:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise

    if not temp_paths:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="No valid files uploaded")

    api_key, base_url = _llm_creds()
    manager.update_kb_status(
        name=kb_key,
        status="processing",
        progress={
            "stage": "queued",
            "message": f"Queued {len(temp_paths)} file(s) for incremental indexing...",
            "percent": 0,
            "current": 0,
            "total": len(temp_paths),
        },
    )
    background_tasks.add_task(
        run_incremental_add_task, kb_key, tmp_dir, temp_paths, api_key, base_url
    )
    return {
        "message": f"Queued {len(uploaded_names)} file(s) for knowledge base '{kb_key}'.",
        "name": kb_key,
        "files": uploaded_names,
    }
