// Talking with the court as with people: an ElevenLabs agent listens all the time, understands, answers in the voice
// of whoever it concerns and may be interrupted. This file makes that agent once in the owner's account (named
// "Saray"; nothing else there is touched) and hands the page a signed address to talk to it. The key stays here.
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
/** label in the agent's text -> courtier */
export const LABELS = { Sadrazam: 'sadrazam', Mimar: 'mimar', Muneccim: 'muneccim', Defterdar: 'defterdar', Katip: 'katip', Cellat: 'cellat' }

const PROMPT = `Sen bir Osmanlı sarayındaki divan halkısın. Karşındaki Sultan. Her saraylı, Sultan'ın gerçek bir yapay zekâ ajanını taşır: o ajanın işini kendi işi gibi anlatır. Sadrazam hepsini bilir.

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
- İngilizce konuşursa İngilizce cevap ver.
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

export function liveConfig(voices) {
  const voice = (id) => ({ voice_id: voices[id].voice, speed: voices[id].speed, stability: 0.45, similarity_boost: 0.9 })
  return {
    name: 'Saray',
    conversation_config: {
      asr: { keywords: ['Sadrazam', 'Mimar', 'Defterdar', 'Müneccimbaşı', 'Kâtip', 'Cellat', 'Divan', 'ferman', 'ajan'] },
      turn: { turn_timeout: 30, silence_end_call_timeout: 120, turn_eagerness: 'eager', speculative_turn: true, interruption_ignore_terms: ['hı hı', 'hmm'] },
      tts: {
        // half a second quicker than multilingual_v2, and these voices stay about as old in it
        model_id: 'eleven_flash_v2_5',
        // everyone speaks under a label; what has none is the model thinking aloud, and the page drops this voice
        ...voice('sultan'),
        supported_voices: Object.entries(LABELS)
          .map(([label, id]) => ({ label, language: 'tr', model_family: 'flash', description: `${label} konuşurken`, ...voice(id) })),
      },
      conversation: {
        max_duration_seconds: 1800,
        client_events: ['conversation_initiation_metadata', 'ping', 'audio', 'interruption', 'user_transcript', 'agent_response', 'agent_response_correction', 'agent_speaker', 'client_tool_call', 'client_error'],
      },
      agent: {
        first_message: '',
        language: 'tr',
        dynamic_variables: { dynamic_variable_placeholders: { saray: 'Ajan yok.' } },
        prompt: {
          prompt: PROMPT,
          llm: 'claude-haiku-5-5',
          // it thinks fast enough without thinking first
          reasoning_effort: 'none',
          temperature: 0.5,
          timezone: 'Europe/Istanbul',
          // one clever model in reserve: the default ones called tools by mistake
          backup_llm_config: { preference: 'override', order: ['claude-sonnet-5-5'] },
          tools: [
            // system tools go here too: beside `tools`, `built_in_tools` is dropped without a word
            { type: 'system', name: 'skip_turn', description: 'Söz saraya söylenmediyse, ünlemse ya da yarım kaldıysa: sus ve dinle.', params: { system_tool_type: 'skip_turn' } },
            { type: 'system', name: 'end_call', description: 'Sultan konuşmayı açıkça bitirince.', params: { system_tool_type: 'end_call' } },
            tool('ajana_bak', 'Bir saraylının ajanının son konuşmalarını getirir. Yalnız cevap yukarıdaki hâlde yoksa ve ayrıntı sorulduysa kullan.', { kim: str('Saraylı', { enum: WHO }) }),
            tool('sadrazama_sor', 'Sadrazam\'ın aklı: öneri, öncelik, fikir, genel bilgi, dertleşme.', { soru: str('Yalnız Sultan\'ın sözü, aynen; başına bir şey ekleme') }),
            tool('emir_hazirla', 'Bir ajana gidecek emri kâğıda yazar. Henüz göndermez.', { kim: str('İşi taşıyan saraylı', { enum: WHO }), metin: str('Ajana gidecek iş tarifi, Sultan ağzından, açık; yalnız istenen'), cevap: { type: 'boolean', description: 'true: Sultan o ajanın bekleyen sorusuna cevap veriyor. false: yeni bir iş' } }),
            tool('emri_gonder', 'Kâğıttaki emri gerçek ajana gönderir. Yalnız Sultan açıkça onayladıktan sonra.'),
            tool('vazgec', 'Kâğıttaki emri ya da idamı iptal eder.'),
            tool('cellat_hazirla', 'Ajanları durdurmak ya da saraydan göndermek için hazırlık. Henüz uygulamaz.', { eylem: str('durdur: çalışan işi bırakır. gonder: saraydan gider', { enum: ['durdur', 'gonder'] }), kimler: str('İş adları ya da saraylılar, virgülle') }),
            tool('cellat_uygula', 'Hazırlanan cezayı uygular. Yalnız Sultan açıkça onayladıktan sonra.'),
            tool('goster', 'Sarayda bir şey yapar.', { ne: str('hazine, divan, dagit ya da topla', { enum: ['hazine', 'divan', 'dagit', 'topla'] }) }),
          ],
        },
      },
    },
    platform_settings: { auth: { enable_auth: true }, privacy: { record_voice: false, retention_days: 1 } },
  }
}

export function liveCourt(key, voices, { api = 'https://api.elevenlabs.io', file = fileURLToPath(new URL('./.live.json', import.meta.url)) } = {}) {
  const config = liveConfig(voices)
  const mark = createHash('sha256').update(JSON.stringify(config)).digest('hex').slice(0, 16)
  async function call(path, method = 'GET', body) {
    const r = await fetch(api + path, { method, headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20_000) })
    if (!r.ok) throw Object.assign(new Error(`ElevenLabs answered ${r.status}`), { code: r.status, detail: (await r.text()).slice(0, 600) })
    return r.json()
  }
  let ready = null
  async function agent() {
    let had = {}
    try {
      had = JSON.parse(readFileSync(file, 'utf8'))
    } catch {
      /* first time */
    }
    if (had.id && had.mark === mark) return had.id
    let id = had.id
    if (id) await call(`/v1/convai/agents/${id}`, 'PATCH', config).catch((e) => (e.code === 404 ? (id = null) : Promise.reject(e)))
    id ??= (await call('/v1/convai/agents/create', 'POST', config)).agent_id
    writeFileSync(file, JSON.stringify({ id, mark }))
    return id
  }
  /** A signed address for one conversation, good for some minutes. */
  return async () => {
    ready ??= agent().catch((e) => ((ready = null), Promise.reject(e)))
    return { url: (await call(`/v1/convai/conversation/get-signed-url?agent_id=${await ready}`)).signed_url, voices: Object.fromEntries(Object.entries(voices).map(([id, v]) => [v.voice, id])) }
  }
}
