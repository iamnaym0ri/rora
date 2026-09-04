# Rora Intelligence Provider Swap — Architecture Recon

## Objective

Determine exactly what is required to move Rora's Self-Verse intelligence generation from Anthropic to OpenAI.

Do NOT implement the migration yet.

The main question:

> Can Rora switch providers through environment/config changes alone, or are code-level changes required?

The motivation is reducing the per-Self-Verse creation cost.

---

## Scope

Trace the complete intelligence path used when a Self-Verse is created.

Start from the user/request entry point and follow it through:

Self-Verse creation
→ intelligence/orchestration layer
→ prompt construction
→ provider/client selection
→ API request
→ response parsing
→ structured data returned
→ persistence / downstream processing

Also identify any related intelligence calls that share the same provider infrastructure.

Do not assume "Anthropic" references are limited to Self-Verse creation.

---

## 1. Find every provider dependency

Search the repo for at least:

```text
ANTHROPIC
anthropic
Claude
claude
api.anthropic.com
@anthropic-ai/sdk

OPENAI
openai

model
provider
intelligence
completion
messages.create