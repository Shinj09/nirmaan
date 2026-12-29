// Works out the business type from the owner's own words. It only suggests: the owner confirms or changes it.
// "clear" when the words point to one offered type, "notReady" for a kind NIRMAAN is not made for yet, else "unclear".

/** @type {[string, RegExp][]} type as stored → words, in English, Nepali and Nepali written in English */
const WORDS = [
  ["restaurant", /restaurant|\bcaf[eé]|coffee|bakery|\bmomo|\bfood|eatery|khaja|chiya|\btea shop|pizza|bhojanalaya|रेस्टुरेन्ट|रेष्टुरेन्ट|क्याफे|खाजा|चिया|मम|भोजनालय|बेकरी/],
  ["hotel", /hotel|resort|homestay|guest ?house|\blodge|होटल|होमस्टे|लज|रिसोर्ट/],
  ["boutique", /boutique|tailor|stitching|बुटिक|सिलाइ/],
  ["clothing brand", /cloth|fashion|garment|kapada|\bluga|kurt[ai]|\bsaree|\bshoes?\b|फेन्सी|कपडा|लुगा/],
  ["beauty salon", /salon|parlou?r|beauty|barber|\bhair|\bspa\b|\bnails?\b|makeup|ब्युटी|पार्लर|सैलुन|सैलून/],
  ["college", /college|campus|\+2|कलेज|क्याम्पस/],
  ["school", /school|academy|montessori|kindergarten|vidyalaya|स्कुल|स्कूल|विद्यालय|मन्टेसरी/],
  ["retail shop", /\bshop|store|\bmart\b|kirana|\bpasal|grocery|hardware|electronics|stationery|cosmetic|पसल|किराना|मार्ट/],
];
const NOT_READY = /clinic|hospital|pharmacy|medical|doctor|dental|consultanc|law firm|lawyer|accountant|real estate|\bgym\b|fitness|travel agency|trekking|\btours?\b|tuition|coaching|institute|\bngo\b|factory|construction|\bbar\b|\bpub\b|क्लिनिक|अस्पताल|औषधि|फार्मेसी|कन्सल्टेन्सी|ट्युसन|ट्राभल/;

/** @returns {{ kind: "clear", type: string } | { kind: "notReady" } | { kind: "unclear" }} */
export function suggestType(/** @type {string} */ text) {
  const t = String(text ?? "").toLowerCase();
  const found = WORDS.filter(([, re]) => re.test(t)).map(([type]) => type);
  if (NOT_READY.test(t)) return found.length ? { kind: "unclear" } : { kind: "notReady" };
  // "Shop" is said of anything that sells: a momo shop is a restaurant, a clothes shop is a clothing store.
  let types = found.length > 1 ? found.filter((x) => x !== "retail shop") : found;
  // A boutique sells clothes too, so those words together still mean a boutique.
  if (types.includes("boutique")) types = types.filter((x) => x !== "clothing brand");
  return types.length === 1 ? { kind: "clear", type: types[0] } : { kind: "unclear" };
}

/** Nobody needs a phone number or email address to name a kind of business, so none is sent to the AI. */
export function withoutContacts(/** @type {string} */ text) {
  return text.replace(/\S+@\S+/g, " ").replace(/[+\d०-९][\d०-९\s()-]{5,}[\d०-९]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);
}
