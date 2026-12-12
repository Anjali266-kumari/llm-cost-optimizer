# Model Tiers

> **Disclaimer:** All tier assignments below are **provisional engineering product judgments** used solely for filtering candidate models in this prototype. They are **not** verified benchmark results or guarantees of task suitability. Always evaluate candidate models on your own representative prompts and acceptance criteria.

## Task-Specific Quality Tiers (`src/data/modelTiers.ts`)

| Provider | Model ID | Chat | Classification / Extraction | Summarization | Code Generation | RAG / Q&A | Agentic / Multi-step |
|---|---|---|---|---|---|---|---|
| OpenAI | `GPT-4o` | `strong` | `strong` | `strong` | `strong` | `strong` | `strong` |
| OpenAI | `GPT-4o mini` | `economy` | `strong` | `economy` | `economy` | `economy` | `economy` |
| Anthropic | `claude-opus-5-5` | `frontier` | `frontier` | `frontier` | `frontier` | `frontier` | `frontier` |
| Anthropic | `claude-sonnet-5-5` | `strong` | `strong` | `strong` | `strong` | `strong` | `strong` |
| Anthropic | `claude-haiku-5-5` | `economy` | `strong` | `economy` | `economy` | `economy` | `economy` |
| Google Gemini | `gemini-3.1-pro-preview` | `frontier` | `frontier` | `frontier` | `frontier` | `frontier` | `frontier` |
| Google Gemini | `gemini-3.8-flash` | `strong` | `strong` | `strong` | `economy` | `strong` | `economy` |
| Mistral | `mistral-large-latest` | `strong` | `strong` | `strong` | `strong` | `strong` | `strong` |
| Mistral | `mistral-small-latest` | `economy` | `strong` | `economy` | `economy` | `economy` | `economy` |
| DeepSeek | `deepseek-v4-pro` | `strong` | `strong` | `strong` | `strong` | `strong` | `strong` |
| DeepSeek | `deepseek-flash` | `economy` | `strong` | `economy` | `economy` | `economy` | `economy` |
| Groq | `llama-3.3-70b-versatile` | `strong` | `strong` | `strong` | `economy` | `economy` | `economy` |

## Requirement Mapping

- **Must stay frontier** (`frontier`) -> `frontier` only
- **Good enough is fine** (`good_enough`) -> `frontier` or `strong`
- **Cheapest that works** (`cheapest`) -> `frontier`, `strong`, or `economy`

## Sources & Judgment Notes

- Model positioning references:
  - OpenAI: https://developers.openai.com/api/docs/models/gpt-4o and https://developers.openai.com/api/docs/models/gpt-4o-mini
  - Anthropic: https://platform.claude.com/docs/en/about-claude/pricing
  - Google Gemini: https://ai.google.dev/gemini-api/docs/pricing
  - Mistral: https://docs.mistral.ai
  - DeepSeek: https://api-docs.deepseek.com/quick_start/pricing
  - Groq: https://groq.com/pricing
- Smaller/fast models (`GPT-4o mini`, `claude-haiku-5-5`, `mistral-small-latest`, `deepseek-flash`) are provisionally placed at `strong` for `classification` and `economy` for open-ended reasoning, coding, and agentic orchestration.
- `gemini-3.8-flash` is provisionally placed at `strong` for chat/classification/summarization/RAG and `economy` for code generation and agentic workflows.

## TODOs

- Replace provisional placements with task-specific independent benchmark evaluations (and domain-specific evals).
- Verify and add tiers for `llama-3.1-8b-instant` once official pricing is confirmed.
- Evaluate whether newer flagship models (e.g., OpenAI GPT-5 series) should be verified and added to both `pricing.ts` and `modelTiers.ts`.
