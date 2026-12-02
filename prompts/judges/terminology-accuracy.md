Assigned metric: Terminology accuracy.

Input fields: sourceLanguage, targetLanguage, before, reference (clean current source turn), after, applicableGlossary (source/target pairs independently identified for this turn; may be empty), translation.

Pass (1) when the translation accurately renders relevant domain terms, names, acronyms, identifiers, and their intended senses. Where an applicable approved pair is supplied, require its approved target wording; allow grammatical inflection or particles that do not change the term. Judge these same pairs for every candidate, including baseline. Only enforce a pair when its source term is actually meant in this turn; never match blindly on a homonym or require irrelevant glossary entries.

Fail (0) if any relevant term is mistranslated, omitted, confused with another sense, replaced with an unapproved equivalent where an applicable pair requires approved wording, or introduced without support. With no applicable pair, accept any accurate natural equivalent. With no specialist terms, pass if there are no terminology errors. Do not fail solely for tone or an unrelated non-terminological meaning error.
