# Translation memory benchmark

We compared nine ways of adding context to English-to-Japanese workplace translation across 1,000 synthetic meeting excerpts. This repository includes the prompt templates, scoring rubrics, replication protocol, and a local Next.js app with one fictional workshop example.

[Explore the saved benchmark results](https://www.jotme.io/ai-memory-benchmark) · [Run the local app](#run-the-app) · [Read the replication protocol](PROTOCOL.md)

## Study at a glance

GPT-4o mini passed **2,418 of 3,000 rubric checks (80.6%)** at baseline and **2,621 of 3,000 (87.4%)** with all memory layers and the full listener profile. That is a gain of **6.77 percentage points**. Each translation contributed three binary checks, covering contextual awareness, terminology accuracy, and profile fit.

Across the 1,000 paired excerpts, the full combination improved the number of checks passed on 228 excerpts, tied on 683, and scored lower on 89. Median translation-request latency was 1.48 seconds at baseline and 1.51 seconds with the full combination, based on 979 and 1,000 non-reused requests, respectively.

The public replay shows the source excerpts as presented to the translator, the fictional listener profile, saved translations, rubric judgments, and timing. The complete source dataset, including the clean references used for judging, and raw run logs are outside this release. Use the starter sample or your own inputs to reproduce the procedure.

## Run the app

Use Node.js 22. Clone the repository, then run:

```sh
npm ci
npm run dev
```

Open [the experiment](http://127.0.0.1:3001/experiment) to inspect the starter sample without credentials. To run it, enter your OpenAI API key under **API keys**, select **Save locally**, and click **Start**. One sample can make nine translation requests and up to 27 separate judge requests on your provider account. Open **AI judges** to replay your locally saved results.

The defaults are `gpt-4o-mini` for translation and `gpt-6-luna` with medium reasoning for judging. If your account needs a different judge, choose a supported model with structured output, set `JUDGE_MODEL` in `.env.local`, and restart. Record the substitution for any comparison you report.

For a key-free check, run `npm test`. The starter test exercises all nine configurations and all three rubrics with a mock provider.

## Use your own samples

1. Copy `starter/` to `local-inputs/`. Add `BENCHMARK_INPUT_DIR=local-inputs` to `.env.local` alongside any existing settings, then restart the server.
2. Edit the five listener files under `local-inputs/profile/demo-listener/`. Follow the [starter speech document](starter/dataset/samples/sample-001.md) for the required headings. Use a fresh ID such as `sample-002.md` under `local-inputs/dataset/samples/`.
3. Create a [matching prepared summary](starter/dataset/memory/sample-001.md) under `local-inputs/dataset/memory/`. The before hash is SHA-256 of the UTF-8 JSON array of preceding paragraphs as serialized by JavaScript `JSON.stringify`. The summary hash is SHA-256 of the trimmed UTF-8 summary. Record the `o200k_base` token count. The limit is 50 tokens and 400 characters. Update the hashes if the earlier turns or summary change.

Use the ignored `local-inputs/` directory for private material. Generated results and optional recordings are stored under ignored `runs/`; credentials are stored in ignored `.env.local`. The app is intended to run on loopback on your own computer.

## Context configurations

| Configuration | Additional translator inputs |
| --- | --- |
| [Baseline](prompts/translation/baseline.md) | None |
| [Speech vocabulary](prompts/translation/speech-vocabulary.md) | Names and terms that might be misheard |
| [Translation glossary](prompts/translation/translation-glossary.md) | Approved source-to-target term pairs |
| [Short profile](prompts/translation/short-context.md) (Short context in replay) | Short listener profile |
| [Full profile](prompts/translation/full-context.md) (Full context in replay) | Detailed listener profile |
| [Preferences](prompts/translation/preferences.md) | Register, tone, units, and formatting preferences |
| [Conversation history](prompts/translation/real-time-memory.md) (Real-time memory in replay) | A prepared summary of earlier turns |
| [All layers with full profile](prompts/translation/all-layers.md) (All layers in replay) | Vocabulary, glossary, full profile, preferences, and earlier-turn summary |
| [All layers with short profile](prompts/translation/compact-all-layers.md) (Compact all layers in replay) | Vocabulary, glossary, short profile, preferences, and earlier-turn summary |

The [replication protocol](PROTOCOL.md) records the experimental controls, model settings, execution order, and analysis. This experiment used text requests, one fictional listener, and one translation direction. Recognition accuracy, end-to-end live latency, and workplace task completion require separate studies.
