# realm-requirements

How a world's AI layer works, what was asked for, and what became of it.

Two pages. **Map** (`layer.html`), the one to open first, draws the whole world: its realms, the entities each knows about and how they connect,
and for any entity, rule, view, method, action or app a line from the requirement it was made for, through what reads it, to
what fetches its records. It can be entered from either end, and every place on it has an address. It reads the world's own
schema with ordinary queries, so the map and its views are on it as well.

**Requirements** lists every requirement the realms of a world state, in the words of the document it came
from, with what was built for it and what is wrong. The realm holds no requirements and writes nothing.

| The page says | It means |
|---|---|
| Failing | a rule made for it gives another answer than an example of it says |
| Being broken | records broke one of its rules in the last 7 days |
| Not built | nothing in the world says it was made for this |
| Partly built | the requirement needs a kind of part it has not got |
| Reworded since | its words changed after something was built for it |
| Open question | the document left it open |
| Built | something says it was made for this. It does not say that the requirement is satisfied |
| Tested | every criterion has examples and the rules made for it get each right. Only rules can be tested so |
| Tested, not agreed | the same, and nobody has yet said that some of the examples are what the requirement means |

## Building from it

Each requirement that is not simply built has a prompt to copy into a coding agent connected to the world, such as
Claude Code or Codex. The prompt names the `build-a-requirement` skill of this realm, which tells the agent to read the
requirement, build the part in the realm that states it, and record what it was built for. The page reads the world
again every 20 seconds while it is in view, so the result appears by itself.

## Views

| View | Answers |
|---|---|
| `RequirementStatus(days?)` | every requirement and its state |
| `RequirementSource(key)` | the document's words, the criteria, the decisions and the issues |
| `RequirementExamples(key)` | the made-up records it is tested on, how each came out and who agreed to it |
| `RequirementParts(key)` | what carries it out, with its code, file and line |
| `RequirementBreaks(key, days?, limit?)` | the records that broke it, and why |
| `PartsNobodyAskedFor()` | what was built that names no requirement, in realms that state some |
| `RequirementBuilders()` | whether a coding agent has connected |
| `LayerEntities(system?)` | every entity and its realm |
| `LayerRelationships(system?)` | every relationship, its realm and what fetches it |
| `LayerParts()` | every view, rule, action, app, method and skill, with what it reads and what it was made for |
| `LayerEntity(name)` | the properties and methods of one, with its own from what it is a kind of |
| `LayerPart(kind, id)` | one part as it is written |

## What to keep in mind

- **A rule is run on records that are read or written,** not on everything a source holds. A requirement whose records
  nobody has looked at shows as built.
- **A write a rule refused is no break.** It is counted apart, as `refused`.
- **What an app, action or method reads is found in its source.** A query put together as the program runs is not found, and
  the map says so where it shows nothing.
- **It needs a server with `issues` on requirements**, `code` on what is built, `examples` on criteria, and the
  schema in the graph (`ConfigProperty`, `ConfigRelationship`).

## Tests

```sh
AUTH=user:pass APPLIANCE=http://127.0.0.1:11043 python3 tests/verify.py   # the views, against tests/policy-realm
npx playwright test                                                       # the page, against captured answers
```

`tests/policy-realm` is a made-up payments policy with one requirement in each state. Install it first.
