// What the server itself says is written down in both languages; the one that was asked for (?lang=tr or ?lang=en) is
// picked as it leaves. What agents wrote stays as they wrote it.

export const two = (tr, en) => ({ tr, en })
const isTwo = (x) => Object.keys(x).length === 2 && 'tr' in x && 'en' in x

/** The same data with every pair reduced to one language. */
export function inTongue(x, lang) {
  if (!x || typeof x !== 'object') return x
  if (Array.isArray(x)) return x.map((y) => inTongue(y, lang))
  if (isTwo(x)) return inTongue(x[lang], lang)
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, inTongue(v, lang)]))
}
/** Both at once: pair(\`…\`) of texts that are pairs themselves. */
export const both = (make) => two(make('tr'), make('en'))

/** English unless Turkish was asked for: agents and other programs do not say. */
export const langOf = (req) => (new URL(req.url, 'http://palace').searchParams.get('lang') === 'tr' ? 'tr' : 'en')

/** An error the Sultan may read. */
export const refusal = (tr, en, status = 409) => Object.assign(new Error(en), { status, says: two(tr, en) })
export const why = (e, lang) => inTongue(e.says, lang) ?? e.message
