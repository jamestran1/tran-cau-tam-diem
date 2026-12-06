# News feed fixtures

Recordings of the news layer's **input**: feed documents in the shapes the real
sources use. None of this is copied from a publisher — every headline, address
and description here is invented for the tests, and written in the structure of
the feed it stands for.

| File | Stands for | What it exercises |
| --- | --- | --- |
| `bbc-pl.xml` | BBC Sport | RSS 2.0, text in `CDATA`, `&amp;` inside a link, `guid` that is not a permalink, a namespaced `media:thumbnail` |
| `standard-pl.xml` | Evening Standard / The Independent | HTML inside the description, `dc:date` beside `pubDate`, several `category` elements, a namespaced element with a child |
| `football-italia.xml` | Football Italia (WordPress) | numeric entities in the title, HTML-escaped text inside `CDATA`, `content:encoded` (the article body, which must never be shown) |
| `tmw.xml` | TuttoMercatoWeb | plain-text item, Italian wire copy that opens with a dateline (`(ANSA) - ROMA, 06 DIC - `) |
| `znews.xml` | Znews / VnExpress | Vietnamese text, an image wrapped in a link at the top of the description, `+0700` timestamps |
| `atom.xml` | — | Atom: the address is an attribute of `<link rel="alternate">`, dates in `published`/`updated`, a category in `term` |
| `rss1.xml` | — | RSS 1.0 (RDF): items sit beside the channel |
| `single-item.xml` | — | a feed with one entry still yields a list |
| `empty.xml` | — | a valid feed with nothing published |
| `not-a-feed.html` | — | an HTML page served where a feed used to be |
| `truncated.xml` | — | a document cut off before its root closes |
| `bad-links.xml` | — | items that must be dropped (script address, no title), and addresses found through the `guid` |
| `entity-attack.xml` | — | a document declaring nested entities ("billion laughs") |

Load them with `loadNewsFixture("bbc-pl")` from `tests/helpers/fixtures.ts`.
