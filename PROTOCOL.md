# Replication protocol

Use this procedure to run a comparable text translation experiment with your own inputs. The original corpus was synthetic and built around a single fictional workplace listener. Changing the corpus, profile, or model version can change the results.

## 1 Prepare one frozen set of inputs

| Field | Purpose |
| --- | --- |
| Sample ID and language pair | Pair the same source item across configurations and models |
| Earlier source turns | Prepare the history summary and provide context to judges |
| Current source transcript | Provide the same translation target to every configuration |
| Clean source reference | Judge the intended current turn |
| Later source turns | Help judges interpret the current turn while preserving ambiguity that existed at the time |
| Listener profile | Provide both a short profile and a detailed version |
| Preferences | Specify requested output register, tone, units, and formatting |
| Speech vocabulary | Supply source-language names and terms that could be misheard |
| Glossary and applicable terms | Supply the approved pairs to enabled translators and identify which pairs apply to the turn for judging |

Freeze these inputs before comparing configurations. The original study evaluated English-to-Japanese text with a synthetic recognition-error pass. If running a similar corruption pass, retain both versions of the current turn and record the error allocation. Keep other turns fixed.

Prepare one summary per source item with the [earlier-turn template](prompts/history-summary.md). Use only earlier turns. The original summaries were prepared with Codex before translation and checked with the GPT‑4o mini tokenizer (`o200k_base`) for a maximum of 50 tokens and 400 characters. Reuse the same validated summary in all three configurations that use history. Use an explicit empty-history marker when an item has no earlier turns.

## 2 Translate and judge

| Role | Model used | Reasoning |
| --- | --- | --- |
| Main translator | `gpt-4o-mini`, returned snapshot `gpt-4o-mini-2024-07-18` | No explicit reasoning setting sent |
| Exploratory translator | `gpt-6-luna` | `none` |
| Exploratory translator | `gpt-6.2-astra` | `low` |
| Primary rubric judge | `gpt-6-luna` for all three rubric calls | `medium` |
| Exploratory direct reviewer | GPT‑6.2 Sol on an overlapping subset | Separate review protocol |

These are the settings used in the study. Record the actual model identifier returned by the provider and any substitutions in your replication. The benchmark calls used the OpenAI Responses API.

1. Select the [configuration template](README.md#context-configurations) and substitute its declared placeholders once. The current transcript goes in the user prompt. The clean reference, later turns, judge output, and disabled layers stay out of the translation request.
2. Submit the nine translation requests for each item using a consistent concurrency policy. In the original runs the configurations started in parallel and judging began after the translations had settled.
3. For each available translation, use the [shared judge prompt](prompts/judges/shared.md) followed by one of the three rubrics below. Each call returns a binary score and a short reason. Keep the configuration and translator identity out of the judge request.
4. Save translation outputs, judgment status, model IDs, and elapsed request durations in your own working storage. Record reused requests and operational errors separately. Never count a missing or failed judge request as a failed rubric check.

Each judge sees the source and target languages, earlier and later turns, the clean current reference, and the candidate translation. Add only the evidence specified by its rubric.

| Call | Additional evidence |
| --- | --- |
| [Contextual awareness](prompts/judges/contextual-awareness.md) | Raw current transcript |
| [Terminology accuracy](prompts/judges/terminology-accuracy.md) | Applicable approved glossary pairs |
| [Profile fit](prompts/judges/profile-fit.md) | Full listener profile and output preferences |

The [independent review rubric](prompts/independent-review.md) describes the separate direct AI review of saved translations. Keep those 100-point scores separate from the three binary rubric checks.

## 3 Compare the outputs

- Calculate each rubric pass rate over valid judgments. For the combined pass rate, divide the total number of passes by three times the number of fully judged turns. Report missing judgments by configuration.
- For a context effect, subtract the baseline score from the context-enabled score within each matched turn, then average the paired differences. For the descriptive intervals, the original study resampled paired turns 10,000 times with replacement and took the 2.5th and 97.5th percentiles.
- Compare translators on matching source inputs and configurations. The main judge also served as one of the exploratory translators. Treat those model comparisons as exploratory.
- For latency, use wall-clock duration for successful, non-reused translation requests. Report the sample count and whether a value is a mean or median. Judging, history preparation, and audio processing are outside this measurement.
