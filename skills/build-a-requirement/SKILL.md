---
name: build-a-requirement
description: "Build what a requirement of this world asks for, and record that it was built for it. Use when the person names a requirement by its key (`<realm>/<id>`), pastes a prompt from the Requirements page, or asks to build the gaps, finish a partly built requirement, check one that was reworded, look into one being broken, or settle an open question."
---

# Build a requirement

The person has requirements in this world and wants one carried out. The work is done when the
Requirements page says so by itself, and that happens only when the link is recorded.

## 1. Read it

| Question | View |
|---|---|
| Its state, what carries it out, what it still needs | `RequirementStatus` |
| The document's own words, how it is to be seen to be met, what was decided | `RequirementSource(key)` |
| The records that broke it, and why | `RequirementBreaks(key)` |

Read the criteria and decisions before designing. A decision says what was turned down: do not build that.

## 2. Settle what the words leave open

Ask about a word with no number or meaning in the records ("promptly", "large"), everything in one
message, once. Do not ask what the words settle. If the world has no data the requirement is about,
say which source is missing and stop: a view that can never return a row carries nothing out.

## 3. Build it in the realm that states it

A link may only name a requirement of its own realm, so the part goes in the realm before the `/` of the key.
Read the authoring brief first. `realm_status` says in `source` where the realm's own files are:

| `source` | Where to build |
|---|---|
| empty | it was written over MCP: `realm_read` lists its files, `realm_write` changes them, `realm_install` puts them in use |
| `path:` and a folder | in that folder, with your own file tools, then `realm_refresh` |
| a repository | in a clone of it, on a branch; tell the person it takes effect when it is merged and the realm updated |

A draft that lacks the realm's other files is not that realm: installing it would replace the realm with what you wrote.
If you cannot reach the files, or the realm is not the person's to change, give them the text to add and stop.

| It asks | Build |
|---|---|
| something that must hold of the data | a rule. It reports what breaks it. Where the world itself writes those records it may also block, and then starts on trial |
| to see or know something | a view |
| something to happen | an action |
| something to look at or work in | an app over views |

Use `needs` where the requirement gives it: it wants every kind of part listed there.

## 4. Record the link

- A rule: `implements: [<id>]` beside it.
- Anything else: an entry in `requirements/traces/`, such as `- { view: LatePayments, implements: [<id>] }`.

Pin it to the words you built from, `<id>@<wording>`, with `wording` from the requirement's `SpecRequirement`.
When the requirement is reworded, the page then says that the part has to be looked at again.

Where the part is for a criterion or a decision too, name that as well.

## 5. Prove it

Try a rule on made-up records whose answers come from the requirement's words. Run a view and read its rows
against the criteria. Then install, run `RequirementStatus` again, and tell the person the state it gives.

## When the prompt is about something else

- **Reworded.** Compare what was built with the new words. Change it if they ask for something else. Pin the link
  again only after that.
- **Being broken.** Say which records and why, from `RequirementBreaks`. The records may be wrong, or the rule. Ask which before
  changing either, and never loosen a rule to make the page go quiet.
- **An open question.** Put it to the person with what the records and the document say. Write down their answer as a
  decision in `requirements/decisions/`, and as a requirement if it asks for something.

Never record a link for something that does not carry the requirement out. Whoever reads the page believes it.
