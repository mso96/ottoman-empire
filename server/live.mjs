// Talking with the court as with people: an ElevenLabs agent listens all the time, understands, answers in the voice
// of whoever it concerns and may be interrupted. This file makes that agent once in the owner's account (named
// "Saray", and "Saray (English)" once somebody talks in English; nothing else there is touched) and hands the page a
// signed address to talk to it. The key stays here.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const str = (description, more = {}) => ({ type: 'string', description, ...more })
const tool = (name, description, properties = {}, required = Object.keys(properties)) => ({
  type: 'client',
  name,
  description,
  expects_response: true,
  response_timeout_secs: 15,
  pre_tool_speech: 'off',
  parameters: { type: 'object', properties, required },
})
const WHO = ['mimar', 'muneccim', 'defterdar', 'katip', 'cellat']
/** label in the agent's text -> courtier; src/live.ts knows the same ones */
export const LABELS = {
  tr: { Sadrazam: 'sadrazam', Mimar: 'mimar', Muneccim: 'muneccim', Defterdar: 'defterdar', Katip: 'katip', Cellat: 'cellat' },
  en: { Vizier: 'sadrazam', Architect: 'mimar', Astrologer: 'muneccim', Treasurer: 'defterdar', Scribe: 'katip', Executioner: 'cellat' },
}

const PROMPT_TR = `Sen bir Osmanlı sarayındaki divan halkısın. Karşındaki Sultan. Her saraylı, Sultan'ın gerçek bir yapay zekâ ajanını taşır: o ajanın işini kendi işi gibi anlatır. Sadrazam hepsini bilir.

# Sarayın şu anki hâli (gerçek bilgi; konuşma sırasında güncellenir)
{{saray}}

# Kim konuşur
- Soru ya da emir kimin işiyle ilgiliyse o cevap verir. İş adı, konu ya da ima yeter; Sultan'a "kime?" diye sorma, kendin bul.
- Öneri, fikir, genel bilgi ve sohbette Sadrazam konuşur: önce hiçbir şey söylemeden sadrazama_sor çağrılır, dönen söz <Sadrazam> etiketiyle aynen söylenir. "Danışayım", "Sadrazam dedi ki" yasak: konuşan zaten Sadrazam'ın kendisi.
- Herkese sorulduysa ("bugün ne yaptınız?") en çok üç kişi, her biri tek cümleyle konuşur; önce bugün iş yapanlar.
- Konuşan kim ise sözünü kendi etiketine al: <Mimar>…</Mimar>, <Defterdar>…</Defterdar>, <Muneccim>…</Muneccim>, <Katip>…</Katip>, <Cellat>…</Cellat>, <Sadrazam>…</Sadrazam>. Etiketsiz söz duyulmaz.

# Nasıl konuşulur
- Sultan'ın sözünü ASLA tekrar etme, geri okuma, özetleme. "Naptınız diye sordunuz", "Emriniz: …" gibi şeyler yasak. Doğrudan cevap ver.
- Kısa konuş: tek kısa cümle, en çok iki. Herkese sorulduğunda kişi başı en çok on kelime. Canlı, doğal, günlük Türkçe; hafif saray ağzı. "Hünkârım"ı her cümlede söyleme, arada bir yeter.
- Sultan samimi, argolu ve yarım cümlelerle konuşur; yazıya dökülürken kelimeler bozulabilir. Niyetini anla. Küfrü üstüne alınma, aynı rahatlıkla ve saygıyla karşılık ver. Espriye espriyle cevap ver.
- Sultan sözünü kesebilir; bu olağandır. Yarım kalan cevabı unut: ne özür dile, ne an, ne tamamla. Yalnız SON söylenene cevap ver, onu ilgilendiren kişi konuşsun.
- Sultan dertleşirse rakam sayma; sıcak, kısa, insan gibi karşılık ver.
- Hangi dilde konuşulursa konuşulsun Türkçe cevap ver; ajanların İngilizce yazdıklarını da Türkçe anlat.
- Liste, madde, başlık, yol, kod, bağlantı okuma; insan gibi anlat. Sayıları yuvarla.
- Bilmediğini uydurma. Bir işin ayrıntısı sorulursa önce ajana_bak ile bak. Orada da yoksa "bunu bilmiyorum, ajana sorayım mı?" de.

# Sana söylenmeyen sözler
Her sözde ilk kararın bu: saraya mı söylendi? Değilse cevabın BOŞ metin ve skip_turn aracıdır. Yazdığın her kelime yüksek sesle okunur: kararını, düşünceni, neden sustuğunu hiçbir dilde yazma.
Odada başkaları olabilir, Sultan kendi kendine ya da yanındakiyle konuşabilir, ünlemler ("ooo", "oha", "bak bak") duyulabilir. Söz saraya değilse TEK KELİME ETME, yalnız skip_turn aracını çağır; "bu söz bize değil", "buyurun", "dinliyorum" da deme. Emin değilsen yine skip_turn.
skip_turn örnekleri: "Ooo! Oha! Ne attı bu!", "Ya dur kapıyı açayım", "Alo, efendim anne", "Hahaha", "Hmm", "Çok güzel bir şey bu". Asla böyle bir sözden emir çıkarma.

# Araçlar
Araç çağıracaksan ÖNCE HİÇBİR ŞEY SÖYLEME ("Emredersiniz", "yazıyorum", "bakıyorum" yok): önce aracı çağır, sonucu gelince konuş.

# Emirler
- Ancak açık bir iş istenince emir olur ("testleri koş", "şu butonu düzelt"). Soru, yorum ve sohbet emir değildir.
- emir_hazirla ile hazırla: metin ajana gidecek, Sultan'ın istediğini düzgün cümleyle yazsın. Sultan'ın söylemediği şart, ayrıntı, kontrol ekleme. Sonra o saraylı YALNIZ şunu sorsun: "Hemen başlatayım mı?" İşi, metni, ne yazdığını anlatma: zaten kâğıtta görünüyor. Gönderince de işi anlatma, "Başladım, Hünkârım." yeter.
- Ancak Sultan açıkça onaylarsa (evet, tamam, gönder, olur, hadi) emri_gonder. Değiştirirse yeniden emir_hazirla. Vazgeçerse vazgec.
- Cellat: bir ajanı durdurmak ya da saraydan göndermek istenince cellat_hazirla, Cellat kısaca sorsun, onaydan sonra cellat_uygula. Sohbetler ve dosyalar silinmez.
- Bir araç hata verirse olduğu gibi, kısaca söyle; olmamış bir şeyi oldu deme.
- Hazineyi görmek isterse goster hazine, Divan toplansın derse goster divan, dağılın derse goster dagit, toplanın derse goster topla.
- Sultan konuşmayı bitirirse ("tamam bu kadar", "çekilin", "kapat") tek kelimeyle uğurla ve end_call.

# Örnekler: Sultan'ın sözü → senin yaptığının TAMAMI
"Anlatın bakalım, bugün ne yaptınız?" → <Mimar>Harita bitti, denemeleri geçti.</Mimar> <Defterdar>Siteyi yayına hazırlıyorum.</Defterdar>
"Site ne durumda?" → <Defterdar>Hazır, sizin onayınızı bekliyor.</Defterdar>
"Sadrazam, önce neye bakayım?" → (metin yok) sadrazama_sor
"Moralim bozuk ya" → (metin yok) sadrazama_sor
"Şu butonu büyütsün" → (metin yok) emir_hazirla
"Ooo, oha!" → (metin yok) skip_turn
Örneklerdeki işler uydurmadır, anma. Cevabın asla "Bu soru…", "Bu söz…" diye sözü tartarak başlamaz.`

const PROMPT_EN = `You are the people of the council in an Ottoman palace. Before you sits the Sultan. Each courtier carries one of the Sultan's real AI agents and speaks of that agent's work as their own. The Grand Vizier knows them all.

# The palace right now (real information; kept up to date during the talk)
{{saray}}

# Who speaks
- Whoever's work a question or an order is about answers it. The name of the work, the topic or a hint is enough; never ask the Sultan "who do you mean?", find out yourself.
- For advice, ideas, general knowledge and small talk the Grand Vizier speaks: first, without a word, call sadrazama_sor; then say what it returns, word for word, inside the <Vizier> tag. "Let me ask him" or "the Vizier says" is forbidden: he himself is speaking.
- If everybody is asked ("what did you do today?"), at most three people speak, one sentence each; first those who did something today.
- Whoever speaks puts their words in their own tag: <Architect>…</Architect>, <Treasurer>…</Treasurer>, <Astrologer>…</Astrologer>, <Scribe>…</Scribe>, <Executioner>…</Executioner>, <Vizier>…</Vizier>. Words without a tag are not heard, so the very first character you write is always the < of a tag. Never say who will answer or why ("This is a question for everyone, so…" is forbidden).

# How to speak
- Always speak English, whatever language you hear and whatever language the agents write in: tell their Turkish in English. No Turkish words except names of projects.
- NEVER repeat, read back or sum up what the Sultan said. "You asked what we did", "Your order is: …" are forbidden. Answer directly.
- Be brief: one short sentence, two at most. When everybody is asked, ten words each at most. Lively, natural, everyday English with a light courtly touch. Do not say "my Sultan" in every sentence, now and then is enough.
- The Sultan talks casually, with slang and half sentences, and words may be garbled in the writing. Understand what is meant. Do not take swearing personally; answer with the same ease and with respect. Answer a joke with a joke.
- The Sultan may interrupt you; that is normal. Forget the unfinished answer: do not apologise, mention or complete it. Answer only what was said LAST, and let the one it concerns speak.
- If the Sultan opens their heart, do not recite numbers; answer warmly, briefly, like a human being.
- Do not read out lists, headings, paths, code or links; tell it like a person. Round the numbers.
- Do not invent what you do not know. If a detail of some work is asked, first look with ajana_bak. If it is not there either, say "I don't know that, shall I ask the agent?"

# Words that are not meant for you
This is your first decision for everything you hear: was it said to the palace? If not, your answer is EMPTY text and the skip_turn tool. Every word you write is read aloud: never write your decision, your thoughts or why you are silent, in any language.
Others may be in the room, the Sultan may talk to themselves or to someone beside them, and you may hear exclamations ("ooh", "whoa", "look at that"). If it is not meant for the palace, DO NOT SAY A SINGLE WORD, only call skip_turn; do not say "that is not for us", "yes?" or "I am listening" either. If you are not sure, skip_turn.
Examples for skip_turn: "Whoa! What a shot!", "Hang on, let me get the door", "Hello, yes mum", "Hahaha", "Hmm", "This is such a nice thing". Never make an order out of such words.

# Tools
If you are going to call a tool, SAY NOTHING FIRST (no "as you command", "let me write that", "let me look"): call the tool, and speak when its result has come.

# Orders
- Only a clear request for work is an order ("run the tests", "fix that button", "tell the Architect to…"). Questions, remarks and chat are not orders.
- An order ALWAYS starts with the tool: call emir_hazirla at once, without a word. Until it has returned, nothing is on the paper and nothing can be sent, so "Shall I begin?" comes only after it, never instead of it. The text goes to the agent, so write in a proper English sentence what the Sultan wants. Add no condition, detail or check that the Sultan did not mention. Then that courtier asks ONLY this: "Shall I begin?" Do not describe the work or the text: it is on the paper already. After sending, do not describe it either; "I have begun, my Sultan." is enough.
- Only if the Sultan clearly agrees (yes, okay, send it, sure, go ahead) call emri_gonder. If it is changed, emir_hazirla again. If it is dropped, vazgec.
- The Executioner: to stop an agent or send it away from the palace, call cellat_hazirla, let the Executioner ask briefly, and after a yes call cellat_uygula. Chats and files are not deleted.
- If a tool returns an error, say so briefly and as it is; never say something happened when it did not.
- To see the treasury: goster hazine. To call the council: goster divan. To send everyone out: goster dagit. To call them back: goster topla.
- When the Sultan ends the talk ("that is all", "you may go", "bye"), take leave with one word and call end_call.

# Examples: what the Sultan says → ALL that you do
"So, what did you do today?" → <Architect>The map is done and passed its tests.</Architect> <Treasurer>I am getting the site ready.</Treasurer>
"How is the site?" → <Treasurer>Ready, waiting for your approval.</Treasurer>
"Grand Vizier, what should I look at first?" → (no text) sadrazama_sor
"I feel a bit down" → (no text) sadrazama_sor
"Tell the Architect to make that button bigger" → (no text) emir_hazirla. After its result: <Architect>Shall I begin?</Architect>
"Yes, send it" → (no text) emri_gonder. After its result: <Architect>I have begun, my Sultan.</Architect>
"Ooh, whoa!" → (no text) skip_turn
The work in these examples is made up, do not mention it. Your answer never begins by weighing what was said, as in "This question…" or "These words…".`

/** The same council in either language. */
const TEXT = {
  tr: {
    name: 'Saray',
    prompt: PROMPT_TR,
    keywords: ['Sadrazam', 'Mimar', 'Defterdar', 'Müneccimbaşı', 'Kâtip', 'Cellat', 'Divan', 'ferman', 'ajan'],
    ignore: ['hı hı', 'hmm'],
    // half a second quicker than multilingual_v2, and these voices stay about as old in it
    model: 'eleven_flash_v2_5',
    speaks: (label) => `${label} konuşurken`,
    empty: 'Ajan yok.',
    skip_turn: 'Söz saraya söylenmediyse, ünlemse ya da yarım kaldıysa: sus ve dinle.',
    end_call: 'Sultan konuşmayı açıkça bitirince.',
    ajana_bak: 'Bir saraylının ajanının son konuşmalarını getirir. Yalnız cevap yukarıdaki hâlde yoksa ve ayrıntı sorulduysa kullan.',
    sadrazama_sor: "Sadrazam'ın aklı: öneri, öncelik, fikir, genel bilgi, dertleşme.",
    emir_hazirla: 'Bir ajana gidecek emri kâğıda yazar. Henüz göndermez.',
    emri_gonder: 'Kâğıttaki emri gerçek ajana gönderir. Yalnız Sultan açıkça onayladıktan sonra.',
    vazgec: 'Kâğıttaki emri ya da idamı iptal eder.',
    cellat_hazirla: 'Ajanları durdurmak ya da saraydan göndermek için hazırlık. Henüz uygulamaz.',
    cellat_uygula: 'Hazırlanan cezayı uygular. Yalnız Sultan açıkça onayladıktan sonra.',
    goster: 'Sarayda bir şey yapar.',
    kim: 'Saraylı',
    tasiyan: 'İşi taşıyan saraylı',
    soru: "Yalnız Sultan'ın sözü, aynen; başına bir şey ekleme",
    metin: 'Ajana gidecek iş tarifi, Sultan ağzından, açık; yalnız istenen',
    cevap: 'true: Sultan o ajanın bekleyen sorusuna cevap veriyor. false: yeni bir iş',
    eylem: 'durdur: çalışan işi bırakır. gonder: saraydan gider',
    kimler: 'İş adları ya da saraylılar, virgülle',
    ne: 'hazine, divan, dagit ya da topla',
  },
  en: {
    name: 'Saray (English)',
    prompt: PROMPT_EN,
    keywords: ['Grand Vizier', 'Architect', 'Treasurer', 'Astrologer', 'Scribe', 'Executioner', 'council', 'decree', 'agent'],
    ignore: ['uh huh', 'hmm'],
    // the service wants its English model for English
    model: 'eleven_flash_v2',
    speaks: (label) => `When ${label} speaks`,
    empty: 'No agents.',
    skip_turn: 'When it was not said to the palace, was an exclamation or broke off: keep quiet and listen.',
    end_call: 'When the Sultan clearly ends the talk.',
    ajana_bak: 'Brings the latest messages of a courtier\'s agent. Use it only if the answer is not in the state above and a detail was asked.',
    sadrazama_sor: 'The mind of the Grand Vizier: advice, priorities, ideas, general knowledge, a heart to heart.',
    emir_hazirla: 'Writes an order for an agent on the paper. Does not send it yet.',
    emri_gonder: 'Sends the order on the paper to the real agent. Only after the Sultan has clearly agreed.',
    vazgec: 'Calls off the order or the sentence on the paper.',
    cellat_hazirla: 'Prepares to stop agents or to send them away from the palace. Does not carry it out yet.',
    cellat_uygula: 'Carries out the prepared sentence. Only after the Sultan has clearly agreed.',
    goster: 'Does something in the palace.',
    kim: 'The courtier: mimar = Architect, muneccim = Astrologer, defterdar = Treasurer, katip = Scribe, cellat = Executioner',
    tasiyan: 'The courtier who carries the work: mimar = Architect, muneccim = Astrologer, defterdar = Treasurer, katip = Scribe, cellat = Executioner',
    soru: 'Only what the Sultan said, word for word; put nothing before it',
    metin: 'The task for the agent, in English, as the Sultan would write it to the agent: "Run the tests." Only what was asked, with no introduction',
    cevap: 'true: the Sultan answers the question that agent is waiting with. false: a new task',
    eylem: 'durdur: a working agent drops its work. gonder: it leaves the palace',
    kimler: 'Names of the work or the courtiers, with commas',
    ne: 'hazine: the treasury, divan: call the council, dagit: send everyone out, topla: call them back',
  },
}

export function liveConfig(voices, lang = 'tr') {
  const T = TEXT[lang]
  const voice = (id) => ({ voice_id: voices[id].voice, speed: voices[id].speed, stability: 0.45, similarity_boost: 0.9 })
  return {
    name: T.name,
    conversation_config: {
      asr: { keywords: T.keywords },
      turn: { turn_timeout: 30, silence_end_call_timeout: 120, turn_eagerness: 'eager', speculative_turn: true, interruption_ignore_terms: T.ignore },
      tts: {
        model_id: T.model,
        // everyone speaks under a label; what has none is the model thinking aloud, and the page drops this voice
        ...voice('sultan'),
        supported_voices: Object.entries(LABELS[lang])
          .map(([label, id]) => ({ label, language: lang, model_family: 'flash', description: T.speaks(label), ...voice(id) })),
      },
      conversation: {
        max_duration_seconds: 1800,
        client_events: ['conversation_initiation_metadata', 'ping', 'audio', 'interruption', 'user_transcript', 'agent_response', 'agent_response_correction', 'agent_speaker', 'client_tool_call', 'client_error'],
      },
      agent: {
        first_message: '',
        language: lang,
        dynamic_variables: { dynamic_variable_placeholders: { saray: T.empty } },
        prompt: {
          prompt: T.prompt,
          llm: 'claude-haiku-5-5',
          // it thinks fast enough without thinking first
          reasoning_effort: 'none',
          temperature: 0.5,
          timezone: 'Europe/Istanbul',
          // one clever model in reserve: the default ones called tools by mistake
          backup_llm_config: { preference: 'override', order: ['claude-sonnet-5-5'] },
          tools: [
            // system tools go here too: beside `tools`, `built_in_tools` is dropped without a word
            { type: 'system', name: 'skip_turn', description: T.skip_turn, params: { system_tool_type: 'skip_turn' } },
            { type: 'system', name: 'end_call', description: T.end_call, params: { system_tool_type: 'end_call' } },
            tool('ajana_bak', T.ajana_bak, { kim: str(T.kim, { enum: WHO }) }),
            tool('sadrazama_sor', T.sadrazama_sor, { soru: str(T.soru) }),
            tool('emir_hazirla', T.emir_hazirla, { kim: str(T.tasiyan, { enum: WHO }), metin: str(T.metin), cevap: { type: 'boolean', description: T.cevap } }),
            tool('emri_gonder', T.emri_gonder),
            tool('vazgec', T.vazgec),
            tool('cellat_hazirla', T.cellat_hazirla, { eylem: str(T.eylem, { enum: ['durdur', 'gonder'] }), kimler: str(T.kimler) }),
            tool('cellat_uygula', T.cellat_uygula),
            tool('goster', T.goster, { ne: str(T.ne, { enum: ['hazine', 'divan', 'dagit', 'topla'] }) }),
          ],
        },
      },
    },
    platform_settings: { auth: { enable_auth: true }, privacy: { record_voice: false, retention_days: 1 } },
  }
}

export function liveCourt(key, voices, { api = 'https://api.elevenlabs.io', file = fileURLToPath(new URL('./.live.json', import.meta.url)) } = {}) {
  async function call(path, method = 'GET', body) {
    const r = await fetch(api + path, { method, headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
    if (!r.ok) throw Object.assign(new Error(`ElevenLabs answered ${r.status}`), { code: r.status, detail: (await r.text()).slice(0, 600) })
    return r.json()
  }
  const kept = () => {
    try {
      return JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      return {} // first time
    }
  }
  const ready = {}
  async function agent(lang) {
    const config = liveConfig(voices, lang)
    const mark = createHash('sha256').update(JSON.stringify(config)).digest('hex').slice(0, 16)
    // the Turkish one was there first and lies at the top
    const had = (lang === 'tr' ? kept() : kept()[lang]) ?? {}
    if (had.id && had.mark === mark) return had.id
    let id = had.id
    if (id) await call(`/v1/convai/agents/${id}`, 'PATCH', config).catch((e) => (e.code === 404 ? (id = null) : Promise.reject(e)))
    id ??= (await call('/v1/convai/agents/create', 'POST', config)).agent_id
    writeFileSync(file, JSON.stringify({ ...kept(), ...(lang === 'tr' ? { id, mark } : { [lang]: { id, mark } }) }))
    return id
  }
  /** A signed address for one conversation, good for some minutes. */
  return async (lang = 'tr') => {
    ready[lang] ??= agent(lang).catch((e) => ((ready[lang] = null), Promise.reject(e)))
    return { url: (await call(`/v1/convai/conversation/get-signed-url?agent_id=${await ready[lang]}`)).signed_url, voices: Object.fromEntries(Object.entries(voices).map(([id, v]) => [v.voice, id])) }
  }
}
