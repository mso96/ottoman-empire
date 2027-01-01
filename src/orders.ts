// Understanding what the Sultan says out loud. Plain functions, no guessing beyond names and a few set
// phrases: anything else is an order and is read back before it goes to a real agent.

const NAMES: [string, RegExp][] = [
  ['sadrazam', /^(baş ?vezir|sadrazam|sadr-?ı ?azam|vezir|paşa|grand vizier)/],
  ['mimar', /^(mimar ?başı|mimar sinan|mimar|sinan|architect)/],
  ['defterdar', /^(defterdar|treasurer)/],
  ['muneccim', /^(müneccim ?başı|müneccim|astrologer)/],
  ['katip', /^(k[âa]tip|scribe)/],
  ['cellat', /^(cellat|celladım|cellad|executioner)/],
]
/** what may hang on a name: "Mimar'a", "Defterdarım", "Kâtibe söyle" */
const SUFFIX = /^(?:'?(?:ım|im|um|üm|[ıiuü]|y?[ae]|n?[ae])(?![\p{L}]))?/u

export const lower = (s: string) => s.toLocaleLowerCase('tr').replace(/i̇/g, 'i').replace(/[’‘`]/g, "'").normalize('NFC')
const ASCII: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' }
/** letters and digits only, so "Paper Boat\'i" and "paperboat" meet */
const fold = (s: string) => lower(s).replace(/[ışğüöçâîû]/g, (c) => ASCII[c]).replace(/[^a-z0-9]/g, '')
const SEATS: Record<string, string[]> = { mimar: ['mimar', 'mimarsinan', 'sinan', 'mimarbasi'], muneccim: ['muneccim', 'muneccimbasi'], defterdar: ['defterdar'], katip: ['katip'], cellat: ['cellat'] }
const words = (s: string) => lower(s).match(/[\p{L}\d]+/gu) ?? []

const YES = new Set('evet olur tamam gönder yolla onay onaylıyorum onayladım uygundur uygun aynen peki ferman olsun buyur yes yeah yep send approve approved go ahead ok okay sure do'.split(' '))
const NO = new Set('hayır olmaz vazgeç vazgeçtim iptal istemez istemem gönderme yollama yapma dur no nope cancel stop don'.split(' '))
const FILLER = new Set('hünkâr efendim lütfen hemen bunu onu öyle o et ya be hadi haydi it that please the t'.split(' '))

/** A clear yes or no and nothing else; null when there is more to it. */
export function verdict(text: string): 'yes' | 'no' | null {
  const w = words(text)
  if (!w.length || w.length > 6 || !w.every((x) => YES.has(x) || NO.has(x) || FILLER.has(x))) return null
  if (w.some((x) => NO.has(x))) return w.some((x) => YES.has(x) && !['olsun', 'onay', 'do', 'et'].includes(x)) ? null : 'no'
  return w.some((x) => YES.has(x)) ? 'yes' : null
}

/** "Hayır, ..." before a corrected order. */
export const withoutNo = (text: string) => text.replace(/^\s*(hayır|yok|olmadı|no)[\s,.!]+/i, '').trim()

export type Heard =
  | { kind: 'order'; to: string | null; text: string }
  | { kind: 'summon'; to: string }
  /** "what did you do today?"; `to` null: everybody */
  | { kind: 'report'; to: string | null }
  | { kind: 'gold' | 'realm' | 'greet' | 'praise' | 'hush' }
  | { kind: 'divan' | 'disperse' | 'gather' | 'dismiss' | 'petitions' }

const SET_PHRASES: [Exclude<Heard['kind'], 'order' | 'summon' | 'report'>, RegExp][] = [
  ['divan', /^(divan[ıi]?|council)( hemen)? (topla|toplansın|kur|kurulsun|başlasın)$|^call the (divan|council)$/],
  ['disperse', /^(divan[ıi]? )?(dağıt|dağılın|dağılsın)$|^(hepiniz )?çıkın$/],
  ['gather', /^(hepiniz )?(toplanın|geri gelin)$|^herkes gelsin$/],
  ['dismiss', /^(çekil|çekilebilirsin|gidebilirsin|dismissed)$/],
  ['petitions', /^(arzı? olan|bekleyen)( var mı)?$|^(arzları|sıradakini?) (göster|getir|gelsin)$|^sıradaki( gelsin)?$/],
]
const COME = /^(gel|gelsin|buraya gel|huzuruma( gel| gelsin)?|yanıma gel|come|come here)$/

// ---------- questions the palace answers by itself ----------

/** words that change nothing about what is asked */
const CHAFF = new Set(
  'bakalım bakayım hadi haydi hele peki şimdi bugün dün ya yahu lan ulan olum oğlum be bana bize söyle söyleyin söylesene diyorum dedim arkadaşlar beyler ağalar paşalar efendiler hepiniz herkes sırayla tek bir şu ana kadar bu gün sabahtan beri siz sen sizler evet e ee eee hey ey yani acaba lütfen today so guys everyone now please me'.split(' ').map((w) => fold(w)),
)
const TELL = /^(?:anlat(?:in|iniz|sana|saniza|sin|sinlar)?|konus(?:un)?|tell|report|rapor|ozet)$/
const ASK = [
  /^(?:ne|neler)(?: isler| is)? (?:yapti(?:n|niz|k|lar)?|yapiyor(?:sun|sunuz|lar)?|yapmis(?:sin|siniz|lar)?|yaptiniz mi|bitti|bitirdi(?:n|niz)?|hallettiniz|hallettin|oldu|oluyor|olmus|var(?: ne yok)?|degisti)$/,
  /^nap(?:tin|tiniz|tiniz|tilar|iyorsun|iyorsunuz|iyosun|iyosunuz|iyonuz|iyon|iyorlar|tiz)$/,
  /^(?:ne haber|naber|nasil gidiyor|nasil gitti|gidisat (?:ne|nasil)|(?:son )?durum(?:lar)?(?: ne| nedir| nasil)?|vaziyet(?: ne| nedir)?)$/,
  /^(?:isler|isiniz|isin|is) (?:nasil(?: gidiyor| gitti)?|ne durumda|ne alemde|bitti mi|tamam mi)$/,
  /^ne (?:durumda(?:sin|siniz)?|alemde(?:sin|siniz)?)$/,
  /^(?:bitti mi|bitirdin mi|bitirdiniz mi|hazir mi)$/,
  /^(?:rapor|ozet|bilgi|hesap)(?: ver| verin| et| edin| istiyorum| gec| gecin| alalim)?$/,
  /^(?:what did you do|what have you done|what are you doing|what is going on|whats going on|what happened|how is it going|hows it going|status|status report|report)$/,
]
const REALM = [
  /^(?:kim(?:ler)?|hangisi) (?:calisiyor|bosta|mesgul|ne yapiyor|var)$/,
  /^(?:kac|kac tane) (?:ajan|agent|kisi|adam)\w* (?:var|calisiyor|bosta)$/,
  /^who is (?:working|free|idle)$/,
]
const GOLD = /^(?:hazine\w*|sandik\w*|altin\w*)(?: (?:ne durumda|ne kadar|ne var|nasil|dolu mu|doldu mu|kac|goster))?$|^(?:hazine\w* )?kac (?:is|altin\w*) (?:bitti|var|yapti\w*|bitirdi\w*)$/
const GREET = /^(?:selam|merhaba|selamun aleykum|gunaydin|iyi aksamlar|iyi geceler|nasilsin|nasilsiniz|hello|hi|good morning|how are you)(?: (?:nasilsin|nasilsiniz))?$/
const PRAISE = /^(?:aferin|bravo|eyvallah|sagol|sag ol|sagolun|sag olun|tesekkurler|tesekkur ederim|elinize saglik|eline saglik|cok guzel|cok iyi|harika|thank you|thanks|well done|good job)$/
const HUSH = /^(?:sus|susun|yeter|kes sesini|kesin sesinizi|quiet|be quiet|silence)$/

function question(text: string): Heard | null {
  let to: string | null = null
  const all = words(text)
  if (all.length > 14) return null
  const left: string[] = []
  for (const w of all) {
    const f = fold(w)
    const seat = Object.keys(SEATS).find((id) => SEATS[id].some((n) => f === n || f === `${n}im`)) ?? (f === 'sadrazam' || f === 'sadrazamim' ? 'sadrazam' : undefined)
    if (seat) to ??= seat
    else if (!CHAFF.has(f) && !(f === 'sinan' && to === 'mimar')) left.push(f)
  }
  const tell = left.some((w) => TELL.test(w))
  const core = left.filter((w) => !/^anlat|^konus/.test(w)).join(' ')
  if (GOLD.test(core)) return { kind: 'gold' }
  if (ASK.some((rx) => rx.test(core)) || (tell && !core)) return { kind: 'report', to }
  if (REALM.some((rx) => rx.test(core))) return { kind: 'realm' }
  if (to) return null
  if (GREET.test(core)) return { kind: 'greet' }
  if (PRAISE.test(core)) return { kind: 'praise' }
  if (HUSH.test(core)) return { kind: 'hush' }
  return null
}

export function understand(said: string): Heard {
  const text = said.trim()
  const flat = words(text).join(' ')
  for (const [kind, rx] of SET_PHRASES) if (rx.test(flat)) return { kind }
  const asked = question(text)
  if (asked) return asked
  const low = lower(text)
  // the locale-aware lower case keeps the length, so positions in one are positions in the other
  if (low.length === text.normalize('NFC').length) {
    const src = text.normalize('NFC')
    const lead = /^\s*(?:(?:hey|ey|bre|sevgili)\s+)?/.exec(low)![0].length
    for (const [id, rx] of NAMES) {
      const m = rx.exec(low.slice(lead))
      if (!m) continue
      const end = lead + m[0].length
      const suffix = SUFFIX.exec(low.slice(end))![0].length
      if (/^[\p{L}]/u.test(low.slice(end + suffix))) continue // a longer word, not the name
      const rest = src.slice(end + suffix).replace(/^\s*(?:efendi|ağa|paşa|hazretleri)(?![\p{L}])/iu, '').replace(/^[\s,.:;!-]+/, '').trim()
      if (!rest || COME.test(words(rest).join(' '))) return { kind: 'summon', to: id }
      return { kind: 'order', to: id, text: rest[0].toLocaleUpperCase('tr') + rest.slice(1) }
    }
  }
  return { kind: 'order', to: null, text }
}

// ---------- the Cellat ----------

export interface Someone {
  seat: string | null
  workspace: string
  title: string
  agent: string
  status: string
  away: boolean
}
export type Sentence<T> = { act: 'stop' | 'remove' | 'head'; on: T[]; unclear: string[] }

const LAST: ['stop' | 'remove' | 'head', RegExp][] = [
  ['head', /(?:^|\s)kelle(?:si|leri)ni (?:al|alın|alalım|kes|kesin|uçur|uçurun|vur|vurun)$/],
  ['stop', /(?:^|\s)(?:durdur|durdurun|durduralım|durdurulsun|dur|dursun|dursunlar|(?:işi(?:ni|lerini)? )?bırak|(?:işi(?:ni|lerini)? )?bıraksın(?:lar)?|stop)$/],
  ['remove', /(?:^|\s)(?:sil|silin|silelim|silinsin|sildir|kaldır|kaldırın|kaldıralım|kov|kovun|kovalım|idam et|idam edin|delete|remove)$/],
]
const FIRST: ['stop' | 'remove' | 'head', RegExp][] = [
  ['stop', /^(?:stop|halt) /],
  ['remove', /^(?:delete|remove|fire) /],
  ['head', /^(?:execute|behead) /],
]
const CASE = /^(?:y?[iu]|n[iu]|[iu]?n|n[iu]n|s[iu]|s[iu]n[iu]|y?[ae]|lar[iu]?|ler[iu]?)?$/
const isName = (said: string, name: string) => name.length > 1 && said.startsWith(name) && CASE.test(said.slice(name.length))

/**
 * "Cellat, Mimar\'ı durdur", "micro ve pricing\'i sil", "Map App\'in kellesini al".
 * Null unless the whole phrase is that: "Mimar, şu dosyayı sil" is an order for the Mimar. `present`: the Cellat stands here,
 * so a name he does not know is a question back to the Sultan, not an order.
 */
export function sentenceOf<T extends Someone>(said: string, all: T[], present = false): Sentence<T> | null {
  let low = lower(said).replace(/[.!?…"“”]+/g, ' ').replace(/\s+/g, ' ').replace(/ (?:lütfen|hemen|artık|gitsin|please)$/, '').trim()
  const lead = /^(?:cellat|celladım|executioner)(?:,\s*|\s+)/.exec(low)
  if (lead) low = low.slice(lead[0].length)
  const last = LAST.find(([, rx]) => rx.test(low))
  const first = last ? undefined : FIRST.find(([, rx]) => rx.test(low))
  if (!last && !first) return null
  const rest = last ? low.replace(last[1], '') : low.replace(first![1], '')
  const names = rest.split(/\s*,\s*|\s+(?:ve|ile|and)\s+/).map((n) => n.replace(/(^| )(?:ajan|agent|proje)\S*$/, '').trim()).filter(Boolean)
  const on: T[] = []
  const unclear: string[] = []
  const here = all.filter((a) => !a.away)
  for (const n of names) {
    const f = fold(n)
    const tiers = [
      /^bosta(?:ki|olan|duran)?(?:lar)?i?$|^bos(?:olan|duran)lari?$/.test(f) ? here.filter((a) => a.status === 'idle') : [],
      here.filter((a) => a.seat && SEATS[a.seat]?.some((x) => isName(f, x))),
      here.filter((a) => isName(f, fold(a.workspace))),
      here.filter((a) => isName(f, fold(a.title))),
      here.filter((a) => isName(f, fold(a.agent))),
    ]
    const hit = tiers.findIndex((t) => t.length)
    // two agents of one name: the Sultan has to point
    if (hit < 0 || (hit > 0 && tiers[hit].length > 1)) unclear.push(n)
    else for (const a of tiers[hit]) if (!on.includes(a)) on.push(a)
  }
  if (!lead && !present && (unclear.length || !on.length)) return null
  return { act: (last ?? first)![0], on, unclear }
}

// ---------- whose matter is it? ----------

export interface Person {
  id: string
  /** what their work is called: workspace, chat title */
  name: string
  /** what was said in it lately */
  said: string[]
  at: number
}
const COMMON = new Set(
  'ne neler nedir neden nicin niye nasil kim kime kimin hangi hangisi kac nerede nereye zaman mi mu misin misiniz musun oldu olmus oluyor olsun olarak var yok yapti yaptin yaptiniz yapiyor yapiyorsun yap yapin yapalim bitti biter bitecek bitirdi durum durumda durumu isi isin isler isleri icin ile gibi daha cok simdi sonra once bugun dun yarin bunu sunu onu bana bize sen siz ben biz bir iki bu su o ve veya ama fakat hala hazir tamam proje projesi projede ajan agent hunkarim emir the and for what when how who why where which with that this you your are was did does done is it on in of to'.split(' '),
)
/** the same thing in the Sultan's Turkish and in a project's English name */
const ALSO: Record<string, string[]> = { harita: ['map'], site: ['website', 'web'], sitesi: ['website', 'web'], siteyi: ['website', 'web'], uygulama: ['app'], ses: ['voice'], sesler: ['voice'], saray: ['palace'], sarayi: ['palace'], oyun: ['game'], sablon: ['template'], sablonlar: ['template'], rota: ['route'] }
const stem = (w: string) => (w.length > 5 ? w.slice(0, 5) : w)
const stems = (s: string) => words(s).map(fold).filter((w) => w.length > 2 && !COMMON.has(w))
const wanted = (text: string) => [...new Set(stems(text).map(stem))].map((w) => [w, ...Object.entries(ALSO).filter(([k]) => stem(k) === w).flatMap(([, v]) => v.map(stem))])

/** The one whose work this is about, or null when that is not clear. */
export function concerned(text: string, people: Person[]): string | null {
  const known = people.map((p) => ({ p, name: new Set(stems(p.name).map(stem)), whole: fold(p.name), said: new Set(p.said.flatMap((s) => stems(s).map(stem))) }))
  const score = new Map<string, number>()
  const spoken = fold(text)
  for (const k of known) if (k.name.size && p2(k.p.name).some((n) => n.length > 4 && spoken.includes(n))) score.set(k.p.id, 6)
  for (const forms of wanted(text)) {
    const named = known.filter((k) => forms.some((f) => k.name.has(f)))
    for (const k of named) score.set(k.p.id, (score.get(k.p.id) ?? 0) + 6 / named.length)
    const heard = known.filter((k) => forms.some((f) => k.said.has(f)))
    // a word everybody uses tells nothing
    if (heard.length < known.length || known.length === 1) for (const k of heard) score.set(k.p.id, (score.get(k.p.id) ?? 0) + 1.6 / heard.length)
  }
  const best = known.map((k) => ({ k, s: score.get(k.p.id) ?? 0 })).sort((a, b) => b.s - a.s || b.k.p.at - a.k.p.at)
  if (!best.length || best[0].s < 1.5) return null
  // equal by name (two chats on one project): the one last at work. Equal by talk only: not clear
  if (best[1] && best[0].s < best[1].s * 1.25 && best[0].s < 3) return null
  const tied = best.filter((b) => b.s > best[0].s * 0.8).sort((a, b) => b.k.p.at - a.k.p.at)
  return tied[0].k.p.id
}
/** names written apart or together: "Paper Boat", "paperboat" */
const p2 = (name: string) => name.split('|').map(fold)

const ASKS = /(?:^|\s)(?:ne|neler|neden|niye|nicin|nasil|kim|kimin|hangi|hangisi|kac|nerede|nereye|nedir|mi|mu|misin|misiniz|musun|musunuz|midir|mudur|what|when|how|why|where|which|who|did|does|is|are|can)(?=\s|$)/
/** A question, not a piece of work to do. */
export function isQuestion(text: string) {
  if (/\?\s*$/.test(text)) return true
  const w = words(text).map(fold)
  // "ne varsa sil" is an order: only a question word near the end asks
  return ASKS.test(` ${w.slice(-3).join(' ')}`) && !/(?:yaz|ekle|sil|yap|duzelt|kos|bak|bul|degistir|gonder|hazirla)$/.test(w.at(-1) ?? '')
}
/** "how is it going?" about some work, answered by the account of it */
export const asksState = (text: string) => /(?:^| )(?:ne (?:oldu|olmus|oluyor|durumda|alemde|yapti\w*|yapiyor\w*)|bitti mi|biter mi|bitiyor mu|hazir mi|nasil (?:gidiyor|gitti)|durum\w* (?:ne|nedir|nasil)|tamam mi|devam ediyor mu)(?= |$)/.test(words(text).map(fold).join(' '))

/** What they already said that answers it: up to two sentences, or null when nothing fits. */
export function alreadySaid(text: string, said: string[]): string | null {
  const want = wanted(text)
  if (!want.length) return null
  let best: { n: number; line: string } | null = null
  for (const m of [...said].reverse()) {
    const parts = m.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|[.!?…](?=\S)[^.!?…]*)*[.!?…]*/g)?.map((x) => x.trim()).filter(Boolean) ?? []
    parts.forEach((line, i) => {
      if (line.endsWith('?')) return
      const have = new Set(stems(line).map(stem))
      const n = want.filter((forms) => forms.some((f) => have.has(f))).length
      if (n > (best?.n ?? 0)) best = { n, line: [line, parts[i + 1]].filter((x) => x && !x.endsWith('?')).join(' ') }
    })
  }
  const b = best as { n: number; line: string } | null
  return b && b.n >= Math.max(1, Math.ceil(want.length * 0.6)) ? b.line : null
}

const AGREE = new Set('evet olur tamam gönder gönderin yolla yollayın onay onaylıyorum onayladım uygundur uygun peki hadi haydi başla başlat başlasın başlayın yap yapsın uygula durdur sil kes al olsun yes yeah yep ok okay sure go send do'.split(' ').map(fold))
const REFUSE = new Set('hayır olmaz vazgeç vazgeçtim iptal istemez istemem istemiyorum gönderme yollama yapma durdurma silme kesme alma başlatma dur bekle yok no nope cancel stop dont wait değil'.split(' ').map(fold))
/** Did the Sultan clearly agree? Checked here as well, so that nothing leaves on a misunderstanding. */
export function agreed(text: string) {
  const w = words(text.replace(/['’]/g, '')).map(fold)
  return w.length > 0 && w.length <= 14 && !/\?\s*$/.test(text) && w.some((x) => AGREE.has(x)) && !w.some((x) => REFUSE.has(x))
}
