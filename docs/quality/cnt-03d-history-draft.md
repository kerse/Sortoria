# CNT-03D1 history_starter authoring evidence

Status: authoring complete; factual and editorial approvals **not passed**.

The non-shipped `history_starter` draft contains exactly two English levels and sixteen sourced cards. Both levels use explicit date thresholds, balanced categories, and explanations that repeat the decisive year. Sources were accessed on 2026-07-21 and favor museums, archives, universities, government collections, NASA, and Nobel Prize Outreach.

`pnpm content:drafts:audit` checks the draft schema, exact English key coverage, category references, unique identifiers, one sourced pending-review record per card, exactly two levels, and isolation from shipped content. It deliberately rejects populated approver fields: AI-authored material cannot acquire a human approval through this workflow.

Release state remains false until an identified human fact-checker and editorial approver review every claim and wording. The draft directory is outside package exports and the shipped manifest, so these levels cannot be loaded by the production app.
