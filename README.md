# Translation memory benchmark

A local Next.js app for comparing nine ways of adding context to workplace translation. The app includes the benchmark prompts and one new fictional workshop example. The study corpus, original listener profiles, translations, scores, and recordings are private.

## Run the app

Use Node.js 22. From the cloned repository, run:

```sh
npm ci
npm run dev
```

Open [the experiment](http://127.0.0.1:3001/experiment). The starter loads without credentials. To translate it, enter your own OpenAI API key under **API keys**, save locally, and click **Start**. One sample can make nine translation requests and up to 27 separate judge requests. These use your provider account. The default translator is GPT-4o mini and the default judge is GPT-6 Luna. If your account uses a different judge, set `JUDGE_MODEL` in `.env.local` and restart. Choose a model that supports structured output. Open **AI judges** to replay your locally saved results.

For a key-free check, run `npm test`. The starter test exercises all nine configurations and all three rubrics with a mock provider.

## Use your own samples

Copy `starter/` to `local-inputs/` and set `BENCHMARK_INPUT_DIR=local-inputs` in `.env.local`. Restart the server. Edit the five listener files under `profile/demo-listener/`. Add numbered files named `sample-002.md`, etc., under `dataset/samples/`, with a matching prepared summary under `dataset/memory/`. Follow the starter Markdown headings. The before hash is SHA-256 of the UTF-8 JSON array of preceding paragraphs (JavaScript `JSON.stringify`); the summary hash is SHA-256 of the trimmed UTF-8 summary. Count summary tokens with o200k_base (50 maximum, plus a 400-character limit). Give each new input a fresh ID. The judge receives the clean reference and later turns. Translators receive the current turn and the context permitted for their configuration.

Use the ignored `local-inputs/` directory for private material. Generated results and optional recordings are stored under ignored `runs/`; credentials are stored in ignored `.env.local`. The app is intended to run on loopback on your own computer.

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
