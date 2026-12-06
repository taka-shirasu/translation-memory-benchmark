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

Freeze these inputs before comparing configurations. In the original study, the source-writing model received the fictional listener's profile and instructions on setting, speaking style, and length. We withheld the glossary, rubrics, and expected Japanese translations. Each configuration translated the same current turn.

The controlled corruption pass changed 118 of 2,351 sentence or terminal-fragment units (5.02%) across 110 of 1,000 excerpts. Glossary terms had no greater chance of being selected. For a comparable simulation, retain both versions of the current turn, record the allocation, and keep the surrounding turns fixed.

The original short and full profile texts contained 32 and 819 tokens, respectively, with the GPT-4o mini tokenizer (`o200k_base`). These counts exclude request and prompt overhead. The profiles vary in content as well as length.

Prepare one summary per source item with the [earlier-turn template](prompts/history-summary.md). Use only earlier turns. The original summaries were prepared with Codex before translation and checked with `o200k_base` for a maximum of 50 tokens and 400 characters. Reuse the same validated summary in all three configurations that use history. Use an explicit empty-history marker when an item has no earlier turns.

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

Each judge sees the source and target languages, earlier and later turns, the clean current reference, and one candidate translation. Keep other candidates and their scores out of that request. Later turns can clarify references while ambiguities present at the time of the current turn should remain intact. Add only the evidence specified by each rubric.

| Call | Additional evidence |
| --- | --- |
| [Contextual awareness](prompts/judges/contextual-awareness.md) | Raw current transcript |
| [Terminology accuracy](prompts/judges/terminology-accuracy.md) | Applicable approved glossary pairs |
| [Profile fit](prompts/judges/profile-fit.md) | Full listener profile and output preferences |

The [independent review rubric](prompts/independent-review.md) describes the separate direct AI review of saved translations. Keep those 100-point scores separate from the three binary rubric checks.

## 3 Compare the outputs

- For each rubric, divide passes by the number of valid judgments for that rubric. For a combined rate, use only fully judged excerpts in both the numerator and denominator. Sum their passes across all three rubrics and divide by three times the number of those excerpts. Report missing judgments and denominators by configuration.
- Compare configurations on the same fully judged excerpts. Subtract the baseline's 0–3 score from the context-enabled score on each excerpt. A positive difference is an improvement, zero is a tie, and a negative difference is a decline. Divide the average paired difference by three and multiply by 100 to express the change in percentage points. For the descriptive interval, resample the paired excerpts 10,000 times with replacement and use the 2.5th and 97.5th percentiles.
- Compare translators on matching source inputs and configurations. The main judge also served as one of the exploratory translators. Treat those model comparisons as exploratory.
- For latency, use wall-clock duration for successful, non-reused translation requests. Report the sample count and whether a value is a mean or median. Judging, history preparation, and audio processing are outside this measurement.
