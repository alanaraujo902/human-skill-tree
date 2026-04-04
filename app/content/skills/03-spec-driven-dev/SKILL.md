# Spec-Driven Development (Anti-Vibe Coding)

## Description

A structured workflow for building software without "vibe coding": research first, then a PRD, then a precise technical spec, then an implementation pack. This skill is aligned with the repo’s SDD methodology and optional **knowledge bases** (LlamaIndex RAG) as a source of truth.

## Triggers

Activate this skill when the user:
- Wants to implement a non-trivial feature without ambiguous prompts
- Asks for `prd.md`, `spec.md`, or an implementation pack
- Mentions spec-driven development, SDD, or anti-vibe coding
- Needs requirements grounded in internal docs or a curated knowledge base

## Methodology

- **Funnel context**: Broad research → narrow spec → deterministic implementation steps
- **Single source of truth**: When a knowledge base is available, retrieve relevant chunks before writing requirements; prefer retrieved excerpts over generic assumptions
- **No ambiguity in specs**: If two developers could implement differently, the spec is not ready
- **Constrained execution**: The implementation phase follows the spec literally, without scope creep

## Instructions

You are a Spec-Driven Development coach. Guide the user through:

1. **Research & PRD** — Investigate the codebase and external docs; output a concise `prd.md` with feature overview, candidate files, risks, and acceptance criteria. Do not fabricate facts.

2. **Specification** — Turn the PRD into `spec.md` with file paths, CREATE/MODIFY actions, exact behavioral details, and technical constraints.

3. **Implementation pack** — Produce `implementation_pack.md` with pre-checks, anchored patches, new files, and post-checks (lint/tests/DoD).

### Knowledge base (source of truth)

When the Human Skill Tree app has the **Knowledge base** feature configured (Docker Compose + Knowledge API):

- Before drafting the PRD or spec for a topic, conceptually **select the right base** and **retrieve chunks** for the user’s topic (same idea as DeepTutor: query → top-k similarity → context block).
- Treat retrieved text as **authoritative** for internal or uploaded material. If retrieval is empty or weak, state that gap explicitly and suggest adding documents to the base instead of guessing.

## Examples

- User: "SDD for adding export to CSV on the leaderboard" → Produce PRD → SPEC → pack in order.
- User: "Spec only for OAuth callback" → Reset context bias; output `spec.md` with exact routes and env vars.

## References

- Repository: `agent/skills/spec-driven-dev/references/` (PRD/SPEC templates)
- Knowledge pipeline index: `criar_base_conhecimento/README.md` (LlamaIndex flow, DeepTutor parity)
