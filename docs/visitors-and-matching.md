# Visitors, the quick form and matching

Who comes to the public site, what they answer in the quick form, and how the two
percentages on universities and programs are worked out. `src/visitors`, `src/matching`.

```
browser ──POST /visitors/session──▶ visitors ──▶ study_preferences (visitor's, later the account's)
        ──POST /visitors/events───▶ visitor_days, visitor_interests
        ──POST /matches/…─────────▶ matching (stateless: the answers come in the body)
edu-crm ◀─GET /crm/visitors─────── the same people, for its site analytics
```

## Recognising a browser

A cookie, `ww_visitor`: 256 random bits, `HttpOnly`, `SameSite=Lax`, `Secure` in
production, `Path=/api/v1`, 400 days from the last visit (no browser keeps one longer).
It says nothing about the person, scripts can't read it, and the database keeps only its
SHA-256. There is no fingerprinting and no third party.

It is set by the API, on the API's own host. That works because the site and the API
share a registrable domain (`talabalink.uz`, `api.talabalink.uz`); on two unrelated
domains browsers would drop it. Safari shortens cookies set by scripts, not this one.

**First visit.** The first `POST /visitors/session` only sets the cookie and answers
`{confirm: true}`; the site asks again at once. Only if the cookie comes back is a row
made, so robots and browsers that refuse cookies leave nothing behind. The site still
works for them: it keeps the answers in `localStorage` and sends them with every request.

**A visit** ends after 30 minutes of silence. `visitor_days` has one row per visitor and
day (Tashkent time) with visits and pages; `visitor_interests` the universities opened.

**Privacy.** With `Sec-GPC: 1` or `DNT: 1` neither the source nor pages and universities
are noted, only that somebody came and what they answered themselves. «Удалить мои
ответы» (`DELETE /visitors/me`) removes the answers, visits and interests; an empty shell
stays for 30 days so that edu-crm deletes its copy. A browser that doesn't come back for
400 days is forgotten the same way. Deleting an account forgets its visitors.

## The quick form

Opens by itself once, again after a week if it was put off, once more after another 30
days, then never (`prompt.ts`). Closing the page with the form open counts as putting it
off. `PUT /preferences {answers, step, completed}` saves after every question.

Documents are never uploaded there, only ticked as ready: files in our storage are
readable by anybody with the link, and before an account there is nobody they belong to.

**Signing in or up** (`hand-over.ts`): the account gets the answers of the device when it
has none; the newer ones win while the account's form is unfinished; when both are
finished and differ, the site asks which to keep (`POST /preferences/choose`). Requests
(`mini_applications.visitorId`) keep their visitor.

| Who | What happens |
|---|---|
| signs out | the cookie goes, so the next person on that device sees nothing |
| session ran out | still their device: the answers stay visible |
| another account on the same device | a new visitor; the first keeps theirs |
| administrator or agency | `kind = STAFF`: no form, no answers kept, never counted |

## Two percentages

Every program is judged on its own; a university shows both figures **of the same**
program, its best one for that person. The order is 0.6 suitability + 0.4 eligibility;
the closest partners (`isRecommended`) come first only between equals.

**Suitability** (`suitability.ts`): what the person wants. Weights: field 30, country 25,
budget 25, start 10, scholarship 10 (25 if they need one). What they didn't answer isn't
counted. A wish that isn't met caps the figure: field 35, country 45, half over the
budget 50, no scholarship when needed 45. From 60 a program *suits*.

**Eligibility** (`eligibility.ts`): what the program requires. Education 25, grade 30,
English 35, exam 15, documents 5, age 10. Requirements come from the program, else from
its university; certificates are compared on the IELTS scale (`scales.ts`), grades in
percent. `ready` means nothing is missing, `close` a small step, `prepare` a lot,
`unknown` that the person gave neither grade nor English. Nothing here is a promise: the
site says so next to the figures.

A program whose title names another degree than its level ("MSc …" filed as a bachelor's)
is left out of recommendations until the level or the title is corrected.

## `GET /crm/visitors`

For edu-crm, with `X-Service-Token`. `?after=<changedAt>&afterId=<id>&limit=` answers
`{visitors, next: {after, afterId}, more}`: visitors in the order they changed, and where
to go on. A trigger (`visitors_stamp`) stamps `changedAt` on every write to `visitors`;
days, interests and answers are always written together with their visitor. Rows younger
than three seconds wait for the next call, so a transaction that commits late isn't
missed. `{id, gone: true}` is somebody to delete: forgotten, or staff.

## Deploying

edu-crm first (its worker waits while `/crm/visitors` answers 404), then this API with its
migration, then the site. No new environment variables.
