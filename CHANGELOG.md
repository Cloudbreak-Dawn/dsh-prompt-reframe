# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-23

### Added

- Reframe button in the DSH composer toolbar, immediately left of the model selector (`conversation.input.right` slot).
- Rewrites the current draft with the session's current model and the `reframe` method; returns a preview with the rewritten prompt and 1–3 change notes.
- Explicit preview actions: replace the draft, copy, regenerate, or keep the original. Replacing never sends the message.
- Material ambiguities in the draft are turned into concrete `ask_user_question` questions the executing agent must ask first; expert terms in those questions/options must come with a one-sentence plain-language explanation.
- Draft-change warning, reference-chip guard (copy only), cancellation/timeout handling, and per-session abort on switch or unmount.
- Host route `POST /__prompt-reframe/rewrite` (same-origin, authenticated); no session history is written and the model selection is unchanged.
