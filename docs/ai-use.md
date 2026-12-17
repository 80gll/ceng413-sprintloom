# AI use log

| Tool | Task | Decision or correction | Verification |
| --- | --- | --- | --- |
| ChatGPT Work / Codex | Review course materials and plan features | Used the term project slides for scope. The Go department showcase was an example prompt for a different product. | Compared the five groups with the feature coverage table. |
| ChatGPT Work / Codex | Implement the app, storage, UI and tests | Kept a common domain module for the server and offline demonstration. Added revision checks and immutable historical run details. | Domain tests, service tests and browser demonstration. |
| ChatGPT Work / Codex | Review generated buttons | The first version checked the UI names assign and linked as if they were server actions. That would hide assignment and linked-test controls. Mapped them to move and test. | Checked the permitted actions and tested the browser flow. |
| ChatGPT Work / Codex | Configure CI and packaging | Used PostgreSQL in CI and made production fail if DATABASE_URL is missing. Added container probes and a credential-pattern check. | See GitHub Actions for the result of each revision. |

The team should review the implementation before presenting. The generated code follows the same checks as other code. No live secrets belong in this repository.
