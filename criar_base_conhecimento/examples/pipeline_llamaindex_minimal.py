#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Educational mirror: minimal use of DeepTutor's LlamaIndexPipeline.

This script reuses src.services.rag.pipelines.llamaindex.LlamaIndexPipeline
against a temporary knowledge-base directory. It is NOT a replacement for
the full API + KnowledgeBaseInitializer flow.

Usage (from repository root):
    python criar_base_conhecimento/examples/pipeline_llamaindex_minimal.py \\
        ./some.pdf ./notes.txt --query "What topics are covered?"

Requires:
    - DeepTutor dependencies: pip install -r DeepTutor/requirements.txt
    - PYTHONPATH must include the DeepTutor package root (this script adds ``<repo>/DeepTutor`` by default)
    - Embedding provider configured via .env / DeepTutor.env (same as running DeepTutor)

Optional:
    --deeptutor-root PATH   if your clone lives outside ``<repo>/DeepTutor``
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

# Repository root (examples -> criar_base_conhecimento -> repo root)
_REPO_ROOT = Path(__file__).resolve().parents[2]


def _load_env(deeptutor_root: Path) -> None:
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    load_dotenv(deeptutor_root / "DeepTutor.env", override=False)
    load_dotenv(_REPO_ROOT / ".env", override=False)
    load_dotenv(deeptutor_root / ".env", override=False)


def _parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Index PDF/text files with DeepTutor LlamaIndexPipeline (temp KB dir)."
    )
    p.add_argument(
        "files",
        nargs="+",
        help="Paths to PDF or plain-text files to index",
    )
    p.add_argument(
        "--query",
        default="Summarize the main content.",
        help="Test retrieval query",
    )
    p.add_argument(
        "--kb-name",
        default="demo_minimal_kb",
        help="Knowledge base name (under temp directory)",
    )
    p.add_argument(
        "--top-k",
        type=int,
        default=5,
        help="Retriever similarity_top_k",
    )
    p.add_argument(
        "--deeptutor-root",
        type=Path,
        default=None,
        help="Path to DeepTutor directory (default: <repo>/DeepTutor)",
    )
    return p.parse_args()


async def _run(args: argparse.Namespace) -> int:
    deeptutor_root = (args.deeptutor_root or (_REPO_ROOT / "DeepTutor")).resolve()
    if not deeptutor_root.is_dir():
        print(f"Error: DeepTutor directory not found: {deeptutor_root}", file=sys.stderr)
        return 1
    if str(deeptutor_root) not in sys.path:
        sys.path.insert(0, str(deeptutor_root))
    _load_env(deeptutor_root)

    file_paths = [str(Path(f).resolve()) for f in args.files]
    for fp in file_paths:
        if not Path(fp).is_file():
            print(f"Error: not a file: {fp}", file=sys.stderr)
            return 1

    import tempfile

    with tempfile.TemporaryDirectory(prefix="deeptutor_llamaindex_demo_") as tmp:
        tmp_path = Path(tmp)
        from src.services.rag.pipelines.llamaindex import LlamaIndexPipeline

        pipeline = LlamaIndexPipeline(kb_base_dir=str(tmp_path))
        print(f"Indexing {len(file_paths)} file(s) into temp KB '{args.kb_name}'...")
        ok = await pipeline.initialize(kb_name=args.kb_name, file_paths=file_paths)
        if not ok:
            print("initialize() returned False.", file=sys.stderr)
            return 2

        print(f"Query: {args.query!r}")
        result = await pipeline.search(
            query=args.query,
            kb_name=args.kb_name,
            mode="naive",
            top_k=args.top_k,
        )
        content = result.get("content") or result.get("answer") or ""
        print("--- Retrieved context (preview) ---")
        preview = content[:4000] + ("..." if len(content) > 4000 else "")
        print(preview)
        print("--- End preview ---")
    return 0


def main() -> None:
    args = _parse_args()
    try:
        raise SystemExit(asyncio.run(_run(args)))
    except KeyboardInterrupt:
        raise SystemExit(130) from None


if __name__ == "__main__":
    main()
