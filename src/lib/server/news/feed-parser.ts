import { ALL_ENTITIES, ENTITY_ACTION, EntityDecoder } from "@nodable/entities";
import { XMLParser } from "fast-xml-parser";

/**
 * Turns a feed document into plain articles. Pure: XML in, data out, so it is
 * tested against recorded feeds and never touches the network.
 *
 * What is read: RSS 2.0 (every source today), RSS 1.0 and Atom, so a
 * replacement source needs no code change. What is deliberately not read:
 * `content:encoded`, the article body. The app links to the publisher and
 * shows at most the feed's own excerpt.
 */

/** One article as its feed describes it, before the app decides what it is about. */
export interface RawFeedItem {
  title: string;
  /** Absolute `http(s)` address of the publisher's page. */
  link: string;
  /** ISO-8601 instant, or null when the feed gives no usable date. */
  publishedAt: string | null;
  /** The feed's own short description, as plain text. Null when there is none. */
  summary: string | null;
  /** The feed's category labels, in its order. */
  categories: string[];
  guid: string | null;
}

export class FeedParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FeedParseError";
  }
}

const MAX_TITLE_LENGTH = 300;
const MAX_SUMMARY_LENGTH = 240;
/** Shorter than this, an excerpt is a template token or a picture credit (`{rsn-live-v2}`, `Photo: Getty`), not a summary. */
const MIN_SUMMARY_LETTERS = 12;
const LETTER = /\p{L}/gu;

/**
 * A feed is someone else's document. It may not declare entities of its own,
 * which rules out entity-expansion attacks; numbers (`&#8217;`) and the five
 * XML entities are all a text node needs.
 */
const xmlEntities = new EntityDecoder({ numericAllowed: true, onInputEntity: () => ENTITY_ACTION.BLOCK });

/**
 * Text wrapped in `<![CDATA[…]]>` is literal XML, so the parser decodes none
 * of it, and WordPress feeds put HTML-escaped text in there (`Italy&#8217;s`).
 * That is the one place the whole HTML table is applied.
 */
const htmlEntities = new EntityDecoder({ namedEntities: ALL_ENTITIES, numericAllowed: true, onInputEntity: () => ENTITY_ACTION.BLOCK });
const CDATA = "cdata";

const parser = new XMLParser({
  // Attributes are needed for one thing: the address on an Atom `<link>`.
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  // Tag text stays text: a title of `2026` must not become a number.
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  // A feed with one entry still yields a list.
  isArray: (tagName) => tagName === "item" || tagName === "entry" || tagName === "category" || tagName === "link",
  // CDATA is kept apart from text, because only CDATA needs a second decoding.
  cdataPropName: CDATA,
  entityDecoder: xmlEntities,
});

type Xml = string | number | boolean | null | undefined | Xml[] | { [key: string]: Xml };

function isObject(value: Xml): value is { [key: string]: Xml } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function listOf(value: Xml | undefined): Xml[] {
  return value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];
}

/** The text of an element, whichever of the shapes the parser gave it. */
function textOf(value: Xml | undefined): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map(textOf).join(" ");
  }
  if (isObject(value)) {
    return Object.entries(value)
      .filter(([key]) => !key.startsWith("@_"))
      .map(([key, child]) => (key === CDATA ? decodeEntities(textOf(child)) : textOf(child)))
      .join(" ");
  }
  return "";
}

function attribute(value: Xml | undefined, name: string): string | null {
  const raw = isObject(value) ? value[`@_${name}`] : undefined;
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : null;
}

/** A tag: `<` or `</`, a letter, then anything up to `>`, quotes included. `5 < 10` is not a tag. */
const TAG = /<\/?[a-zA-Z]([^"'<>]|"[^"]*"|'[^']*')*>/g;
/** Elements that start a new line. Removing them leaves a space, so words on either side do not join. */
const BLOCK_TAG =
  /<\/?(?:p|div|br|li|ul|ol|tr|td|th|table|h[1-6]|blockquote|hr|section|article|figure|figcaption|header|footer|nav|aside|dd|dt|dl|pre)\b[^>]*>/gi;
const ELEMENT_WITH_BODY = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const COMMENT = /<!--[\s\S]*?-->/g;
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g;

function decodeEntities(text: string): string {
  return text.includes("&") ? htmlEntities.decode(text) : text;
}

function clip(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut.trimEnd()}…`;
}

/**
 * Markup to plain text: tags, scripts and stray control characters dropped,
 * whitespace folded. Entities were resolved where the text came from. An
 * inline tag leaves nothing behind, so `Palmer</a>'s` stays `Palmer's`.
 */
function plainText(raw: string): string {
  return raw
    .replace(ELEMENT_WITH_BODY, " ")
    .replace(COMMENT, " ")
    .replace(BLOCK_TAG, " ")
    .replace(TAG, "")
    .replace(INVISIBLE, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isHttpUrl(text: string): boolean {
  try {
    const { protocol } = new URL(text);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/** A timestamp has to say where in the world it was written; one without a zone would move with the server's clock setting. */
const HAS_TIME_ZONE = /(?:Z|[+-]\d{2}:?\d{2}|\s(?:GMT|UTC|UT))$/i;

function parseDate(value: string | null): string | null {
  if (value === null || !HAS_TIME_ZONE.test(value)) {
    return null;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function firstDated(...values: Array<string | null>): string | null {
  for (const value of values) {
    const parsed = parseDate(value);
    if (parsed !== null) {
      return parsed;
    }
  }
  return null;
}

function firstText(record: Record<string, Xml>, ...names: string[]): string | null {
  for (const name of names) {
    const text = textOf(record[name]).trim();
    if (text !== "") {
      return text;
    }
  }
  return null;
}

/** The address of an article, from the publisher's feed only. Anything that is not an `http(s)` URL disqualifies the item. */
function atomLink(entry: Record<string, Xml>): string | null {
  for (const link of listOf(entry.link)) {
    const rel = attribute(link, "rel");
    const href = attribute(link, "href");
    if (href && (rel === null || rel === "alternate") && isHttpUrl(href)) {
      return href;
    }
  }
  return null;
}

function summaryOf(excerpt: string | null): string | null {
  if (excerpt === null) {
    return null;
  }
  const text = clip(plainText(excerpt), MAX_SUMMARY_LENGTH);
  return (text.match(LETTER) ?? []).length >= MIN_SUMMARY_LETTERS ? text : null;
}

function toItem(record: Record<string, Xml>, atom: boolean): RawFeedItem | null {
  const link = atom ? atomLink(record) : firstText(record, "link");
  const guid = firstText(record, "guid", "id");
  // An RSS `<guid>` is the article's address unless marked otherwise.
  const address = link && isHttpUrl(link) ? link : guid && attribute(record.guid, "isPermaLink") !== "false" && isHttpUrl(guid) ? guid : null;
  const title = firstText(record, "title");
  if (!address || title === null) {
    return null;
  }
  return {
    title: clip(plainText(title), MAX_TITLE_LENGTH),
    link: address,
    publishedAt: firstDated(...(atom ? ["published", "updated"] : ["pubDate", "dc:date"]).map((name) => firstText(record, name))),
    summary: summaryOf(firstText(record, "description", "summary", "dc:description")),
    categories: listOf(record.category)
      .map((category) => plainText(textOf(category) || (attribute(category, "term") ?? "")))
      .filter((category) => category !== ""),
    guid: guid === address ? null : guid,
  };
}

/** A document that stops before its root closes was cut off in transit. Parsed as it is, it would look like a quiet day rather than a failure. */
const COMPLETE_DOCUMENT = /<\/(?:rss|feed|rdf:RDF)>\s*$/;

/** Reads every usable article of an RSS or Atom document. Throws `FeedParseError` for anything that is not a whole feed. */
export function parseFeed(xml: string): RawFeedItem[] {
  if (!COMPLETE_DOCUMENT.test(xml)) {
    throw new FeedParseError("Not a feed, or cut off before its end: the document does not close an <rss>, <feed> or <rdf:RDF> root");
  }

  let document: Xml;
  try {
    document = parser.parse(xml);
  } catch (error) {
    throw new FeedParseError(`Not XML: ${error instanceof Error ? error.message : String(error)}`);
  }

  const root = isObject(document) ? document : {};
  const rss = isObject(root.rss) ? root.rss : null;
  const channel = rss && isObject(rss.channel) ? rss.channel : null;
  const rdf = isObject(root["rdf:RDF"]) ? root["rdf:RDF"] : null;
  const atom = isObject(root.feed) ? root.feed : null;

  const [records, isAtom] = channel
    ? [listOf(channel.item), false]
    : rdf
      ? [listOf(rdf.item), false]
      : atom
        ? [listOf(atom.entry), true]
        : [null, false];
  if (records === null) {
    // An error page served with a 200, an empty body, a format nobody announced.
    throw new FeedParseError("Not a feed: no RSS channel, RDF or Atom document at the root");
  }
  return records.filter(isObject)
    .map((record) => toItem(record, isAtom))
    .filter((item): item is RawFeedItem => item !== null);
}
