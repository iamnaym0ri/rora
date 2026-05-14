# Rora Vault

This vault is the working Obsidian map for Rora: generated codebase truth, founder-written strategy notes, Channel Hub v3A navigation, risks, primitives, and the connected life-strategy cluster.

## Open In Obsidian

Install Obsidian, choose File -> Open Vault, and select this folder.

## Layers

- `00 Generated/` is the mechanical layer. It is regenerated from the monorepo and live database metadata. Hand edits there will be overwritten.
- `01 Strategy/` through `06 Life Strategy/` are the editorial layer. These are stable founder-owned notes and are not touched by the refresh script.

## Refresh Mechanical Layer

`cd "99 Scripts" && node refresh-mechanical-layer.mjs`

The script writes only to `00 Generated/`.

## Canvases

- `07 Canvases/Rora.canvas` is the product map. Open here for Channel Hub work.
- `07 Canvases/Life Strategy.canvas` is the life arc map.
- Bridge nodes appear in both canvases so the connection is visible from either side.

## Folder Conventions

Generated notes use lowercase kebab filenames. Editorial notes use Title Case filenames. Frontmatter marks every note as `source: generated` or `source: editorial`.

## Start Here

Open `07 Canvases/Rora.canvas` or `01 Strategy/Rora Command Center.md`.
