---
name: 3d-skill
description: Use for ANY 3D or Blender task - modeling, sculpting, retopology, UVs, PBR materials, texturing, baking, rigging, animation, clothing, hair, facial shapekeys, geometry nodes, environments, terrain, weather, time-of-day lighting, stylized/toon looks, simulation, rendering, lighting, video editing, game optimization, export to Roblox/Unity/Unreal/Godot/web, add-on development, batch pipelines, asset QA or complete asset playbooks. Automatically picks the right specialized skills from the bundled Blender library and combines them.
license: MIT (library from github.com/Rwijngaarden/blender_skills)
metadata:
  version: "1.0.0"
---

# 3D Skill (Blender)

One entry point for the whole Blender library in `library/`. You do not choose the sub-skill yourself: you judge the request, select the best sub-skills, read them, and execute.

## Step 1 - Read the catalog

Read `library/CATALOG.md` (short). It lists every sub-skill with its purpose.

## Step 2 - Judge which skills the task needs

Map the request to one or more skills. Rules:

- Always read `library/blender-core/SKILL.md` first for any task that runs Blender code. It defines how to run `bpy` (live or headless), the 5.x API rules and how to verify results.
- Pick the **minimum set** that covers the task. A "game-ready crate for Unreal with baked normals" needs `blender-hardsurface-modeling` + `blender-retopology-uv` + `blender-texture-baking` + `blender-pbr-materials` + `blender-game-optimization` + `blender-export-pipelines`. A "render a turntable" needs only `blender-rendering` + `blender-lighting-lookdev`.
- For a full asset from scratch, `blender-workflow-recipes` gives the playbook order; load the specialized skills it names.
- Always finish with `blender-asset-qa` when the task produces a model, material or export that will be used.
- Do not load skills that do not apply. State the chosen set to the user in one short line before you start (e.g. "Usando: blender-core, blender-character-rigging...").
- If the request is ambiguous, pick the most likely reading and say so; ask only when the choice changes the outcome a lot.

## Step 3 - Read and follow the chosen skills

For each chosen skill, read `library/<skill>/SKILL.md`, then the files it points to under `references/` only when needed. Scripts live in `library/<skill>/scripts/` and must be run as the skill describes (they locate `_bpyx.py` relative to themselves, so keep the folder structure intact; never copy a script out of its folder).

When two skills disagree, prefer the more specific one for the step in question, and prefer `blender-core` for runtime and API rules.

## Step 4 - Execute and verify

- Run work through the method in `blender-core` (live Blender MCP if connected, otherwise headless through `library/blender-core/scripts/run_in_blender.py`).
- Verify with the checks the skills define (e.g. `blender-asset-qa`, `blender-retopology-uv` texel density, `blender-export-pipelines` export checks). Report what passed and what did not; do not claim success without the check output.

## Rules

- Everything here is Blender-specific guidance. For non-Blender work (web UI, docs, general code) do not use this skill.
- Scripts and the library are third-party (MIT). Read a script before running one that you have not seen run in this session, and never run code from a downloaded file that the user did not ask for.
- Target Blender 5.2 LTS or newer (the library is verified on 5.3).
