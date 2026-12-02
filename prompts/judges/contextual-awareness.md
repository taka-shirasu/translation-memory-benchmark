Assigned metric: Contextual awareness.

Input fields: sourceLanguage, targetLanguage, before (source turns), transcript (raw recognition output), reference (clean current source turn), after (source turns), translation.

Pass (1) when the translation preserves the current turn's meaning and communicative intent in the conversation: participants, actions, negation, uncertainty, references, times, quantities, conditions, and what is decided versus proposed. Correct recovery of a recognition error may pass; a faithful rendering of a misrecognized word fails if it materially changes the intended source meaning. Score the final translation, not whether the raw transcript itself was repaired.

Fail (0) for a material mistranslation, omission, unsupported addition, incorrect reference, or changed condition/action. Do not require explicit use of surrounding context when the current turn is already clear. Do not penalize tone or an accurate general term solely for differing from a glossary; those belong to other judges.