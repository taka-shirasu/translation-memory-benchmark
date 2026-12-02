# Translation memory benchmark

How JotMe evaluated context in English-to-Japanese workplace translation. This repository contains the experimental protocol and the prompt templates used to run and judge the benchmark. To repeat the procedure, bring your own source turns, listener profile, and terminology. The original dataset, translations, judgments, and results are excluded.

## What we did

1. Prepared 1,000 synthetic English source turns around one fictional listener profile. Each item consisted of a current turn, earlier turns, later turns, and a clean source reference. A controlled corruption pass introduced recognition-like errors into some current turns.
2. Translated each current turn with GPT‑4o mini in nine configurations. The baseline received the current turn alone. Each other configuration received one or more types of context.
3. Scored each translation with three separate binary rubric calls. The same judge model evaluated contextual awareness, terminology accuracy, and profile fit with the same source evidence across configurations.
4. Compared configurations on the same turns and measured translation-request latency. Smaller matched comparisons used GPT‑6 Luna and GPT‑6.2 Astra as translators. A separate exploratory review used a single reviewer and a 100-point rubric.

## Context configurations

| Configuration | Additional translator inputs |
| --- | --- |
| [Baseline](prompts/translation/baseline.md) | None |
| [Speech vocabulary](prompts/translation/speech-vocabulary.md) | Names and terms that might be misheard |
| [Translation glossary](prompts/translation/translation-glossary.md) | Approved source-to-target term pairs |
| [Short context](prompts/translation/short-context.md) | Short listener profile |
| [Full context](prompts/translation/full-context.md) | Detailed listener profile |
| [Preferences](prompts/translation/preferences.md) | Register, tone, units, and formatting preferences |
| [Real-time memory](prompts/translation/real-time-memory.md) | A prepared summary of earlier turns |
| [All layers](prompts/translation/all-layers.md) | Vocabulary, glossary, full profile, preferences, and earlier-turn summary |
| [Compact all layers](prompts/translation/compact-all-layers.md) | The same inputs as All layers, with the short profile |

Start with the [replication protocol](PROTOCOL.md) for the data fields, model settings, execution order, and analysis. The benchmark used text requests. Testing recognition accuracy, end-to-end live latency, or workplace task completion requires an additional study.
