# HTTP API

The web page uses these addresses. There is one town per server, and everyone who opens it sees the same one.

- Send and receive JSON. A `POST` needs `Content-Type: application/json`.
- If `RULER_KEY` is set, every `POST` also needs `Authorization: Bearer <key>`. Reading is open to anyone.
- Add `?all=1` to a `GET` for a town, person, event or comparison to include what the ruler can't know. **It is a way to look, not a protection.**
- An error looks like `{"error": "..."}`.

## Reading

| Address | Gives |
|---|---|
| `GET /healthz` | `ok` |
| `GET /api/town` | The town now: time, people, rules, papers, reports, numbers |
| `GET /api/person/:id` | One person's life |
| `GET /api/event/:id` | What led to an event, and what came after |
| `GET /api/compare/:town` | The open town beside another one |
| `GET /api/compare/:town/:person` | One person's life in both |
| `GET /api/changes` | Server-sent events. A new number means the town has changed |

## Acting

### `POST /api/control`

| Body | Does |
|---|---|
| `{"do":"play"}` | Lets time pass |
| `{"do":"pause"}` | Stops after the thoughts in progress |
| `{"do":"moment"}` | Lives through one moment |
| `{"do":"fast","days":10}` | Passes 1 to 30 days by habit, without AI |
| `{"do":"new","size":60}` | Starts a new town of 10 to 300 people, and keeps the old one |

### `POST /api/preview`

`{"text":"The market is closed in the evening"}` gives what the town understands, who carries it out and who must agree. Nothing changes.

### `POST /api/announce`

```json
{ "text": "The market is closed in the evening", "paper": true, "speech": true, "notice": false }
```

| Optional field | Meaning |
|---|---|
| `reading` | The reading from `/api/preview`, so the AI isn't asked twice |
| `repeals` | The code of a rule to remove, such as `"L2"` |
| `form` | A change of government, such as `{"rule":"council"}`. The choices are in `packages/civilization/src/forms.ts` |

### `POST /api/ask`

`{"id":12,"question":"Are you happy here?","before":[]}` gives that person's answer. `before` holds up to four earlier questions and answers. With `id` set to `null`, the question is about the town. Nothing is saved.

### `POST /api/ruling`

| Body | Does |
|---|---|
| `{"type":"appoint","office":"judge","id":12,"out":-1}` | Gives someone an office: `judge`, `official`, `editor` or `council` |
| `{"type":"jail","id":12,"days":3}` | Decides about jail, when the ruler controls the court |
| `{"type":"overrule","law":"L2"}` | Ignores the council's no |
| `{"type":"check","case":1,"id":12}` | Sends someone to look into a report |
| `{"type":"fine","case":1,"id":12,"amount":10}` | Asks for a fine |
| `{"type":"reply","petition":1,"yes":true}` | Answers what a group asked for |
| `{"type":"again","case":1}`, `pardon`, `leave` | Asks again, forgives, or lets it rest |

### `POST /api/towns`

| Body | Does |
|---|---|
| `{"do":"copy","name":"No tax","to":{"at":"law","law":"L1"}}` | Copies the town from just before a rule. Also `{"at":"day","day":5}` or `{"at":"now"}` |
| `{"do":"open","id":"t1"}` | Opens another town |
| `{"do":"catchup","id":"main"}` | Lives until it is as old as that town |
