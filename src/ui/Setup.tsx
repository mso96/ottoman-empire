import { useEffect, useState } from 'react'
import { palace, mock } from '../env'
import { lang, t } from '../lang'
import { useCourt } from '../store'

interface Found {
  source: string
  agents: number | null
  elevenlabs: boolean
  openai: boolean
  /** may agents come before the throne by themselves? null: no Claude Code here */
  comes: boolean | null
}
const keyring = () =>
  [
    { id: 'elevenlabs', title: t('Gerçek sesler ve serbest sohbet', 'Real voices and free conversation'), without: t('Olmazsa tarayıcınızın sesiyle konuşurlar.', 'Without it they speak with your browser’s voice.'), from: t('ElevenLabs anahtarı', 'ElevenLabs key'), url: 'https://elevenlabs.io/app/settings/api-keys' },
    { id: 'openai', title: t('Akıl veren bir Sadrazam', 'A wise Grand Vizier'), without: t('Olmazsa yalnız kimin çalıştığını sayar.', 'Without it he only counts who is at work.'), from: t('OpenAI anahtarı', 'OpenAI key'), url: 'https://platform.openai.com/api-keys' },
  ] as const

const call = async (body?: object): Promise<Found> => {
  const r = await fetch(`/setup?lang=${lang()}`, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json()
  if (!r.ok) throw new Error(j.error)
  return j
}

/** The packaged palace asks this once; later it is under "…". */
export function Setup() {
  const open = useCourt((s) => s.showSetup)
  const set = useCourt((s) => s.set)
  const [found, setFound] = useState<Found | null>(null)
  const [keys, setKeys] = useState<Record<string, string>>({})
  const [error, setError] = useState<{ id: string; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) call().then(setFound, () => setError({ id: '', text: t('Saray sunucusu cevap vermiyor. Hâlâ açık mı?', 'The palace server does not answer. Is it still running?') }))
  }, [open])
  if (!open || !palace || mock) return null
  const KEYS = keyring()

  const enter = async () => {
    setBusy(true)
    setError(null)
    let fresh = false
    for (const { id } of KEYS) {
      const key = keys[id]?.trim()
      if (!key) continue
      try {
        setFound(await call({ [id]: key }))
        setKeys((k) => ({ ...k, [id]: '' }))
        fresh = true
      } catch (e) {
        setBusy(false)
        return setError({ id, text: (e as Error).message })
      }
    }
    await call({ ready: true }).catch(() => {})
    // voices are wired when the page loads
    if (fresh || !palace!.voice !== !found?.elevenlabs) return location.reload()
    setBusy(false)
    set({ showSetup: false })
  }
  const door = async (comes: boolean) => {
    setBusy(true)
    setError(null)
    try {
      setFound(await call({ comes }))
    } catch (e) {
      setError({ id: 'comes', text: (e as Error).message })
    }
    setBusy(false)
  }
  const drop = async (id: string) => setFound(await call({ [id]: '' }))

  return (
    <div className="scrim">
      <form
        className="welcome gold setup"
        role="dialog"
        aria-label={t('Sarayınızı kurun', 'Set up your palace')}
        onSubmit={(e) => {
          e.preventDefault()
          void enter()
        }}
      >
        <h1>{t('Sarayınız', 'Your palace')}</h1>
        <p>
          {!found
            ? t('Ajanlarınız aranıyor…', 'Looking for your agents…')
            : found.agents
              ? t(`${found.source} üzerinden ${found.agents} ajan geldi. Salonda sizi bekliyorlar.`, `${found.agents} ${found.agents === 1 ? 'agent is' : 'agents are'} here from ${found.source}. They are waiting in the hall.`)
              : found.agents === null
                ? t(`${found.source} cevap vermiyor. Giriş yapılmış mı?`, `${found.source} does not answer. Is it signed in?`)
                : t('Henüz ajan yok. Proje klasörünüzde bir tane başlatın, kendiliğinden içeri girer:', 'No agents yet. Start one in your project folder, and it walks in by itself:')}
        </p>
        {found?.agents === 0 && found.source === 'Claude Code' && <pre>claude --bg "{t('yapılacak iş', 'your task')}"</pre>}
        {found && found.comes !== null && (
          <div className="setup__key">
            <b>{t('Onlar size gelsin', 'Let them come to you')}</b>
            <p>
              {found.comes
                ? t('Kapı açık. Bundan sonra başlattığınız ajanlar sorularıyla tahtın önüne gelir, cevabınızı alır almaz işe devam eder.', 'Open. Agents you start from now on step before the throne with their questions, and go on as soon as you answer.')
                : t('Sorusu olan ajan hemen tahtın önüne gelir, cevabınızı alır almaz işe devam eder. Bunun için Claude Code’unuza “empire” adlı küçük bir yardımcı eklenir.', 'An agent with a question steps before the throne at once, and goes on as soon as you answer. This adds a small helper named “empire” to your Claude Code.')}{' '}
              <button type="button" disabled={busy} onClick={() => void door(!found.comes)}>
                {found.comes ? t('Kapıyı kapat', 'Close the door') : t('Kapıyı aç', 'Open the door')}
              </button>
            </p>
            {error?.id === 'comes' && <p role="alert">{error.text}</p>}
          </div>
        )}
        {KEYS.map((k) => {
          const has = found?.[k.id]
          return (
            <div key={k.id} className="setup__key">
              <label htmlFor={`key-${k.id}`}>{k.title}</label>
              {has ? (
                <p>
                  {t('Hazır.', 'Ready.')}{' '}
                  <button type="button" onClick={() => void drop(k.id)}>
                    {t('Anahtarı kaldır', 'Remove the key')}
                  </button>
                </p>
              ) : (
                <>
                  <p>
                    {k.without}{' '}
                    <a href={k.url} target="_blank" rel="noreferrer">
                      {t('Anahtar al', 'Get a key')}
                    </a>
                  </p>
                  <input id={`key-${k.id}`} type="password" autoComplete="off" spellCheck={false} placeholder={`${k.from} ${t('(isteğe bağlı)', '(optional)')}`} value={keys[k.id] ?? ''} onChange={(e) => setKeys({ ...keys, [k.id]: e.target.value })} />
                </>
              )}
              {error?.id === k.id && <p role="alert">{error.text}</p>}
            </div>
          )
        })}
        {error?.id === '' && <p role="alert">{error.text}</p>}
        <div className="welcome__foot">
          <button className="gbtn gbtn--main" disabled={busy}>
            {busy ? t('Bir an…', 'One moment…') : t('Devam', 'Continue')}
          </button>
        </div>
        <small>
          {t(
            'Anahtarlar bu bilgisayarda kalır, o hizmetlerin ücretini siz ödersiniz. Anahtar girerseniz ajanlarınızın ne yaptığının kısa özeti o hizmete gönderilir; şifreler gizlenir.',
            'Keys stay on this computer and you pay those services yourself. With a key, short accounts of what your agents do are sent to that service; passwords are masked.',
          )}
        </small>
      </form>
    </div>
  )
}
