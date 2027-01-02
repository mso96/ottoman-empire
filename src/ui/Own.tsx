import { useState, type FormEvent } from 'react'
import { empire } from '../phrases'
import { touch } from '../env'
import type { Realm } from '../realm'
import { boast, empireCard } from '../share'
import { t } from '../lang'
import { useCourt } from '../store'
import { Picture } from './ShareCard'
import { Icon } from './icons'
import { mine, useName } from './useName'

export const REPO = 'https://github.com/mso96/ottoman-empire'
const COMMAND = `npx ${REPO}/releases/latest/download/ottoman-empire.tgz`
const close = () => useCourt.setState({ showOwn: false })
/** how to have the palace on one's own computer, with one's own agents */
export const install = () => useCourt.setState({ showOwn: 'install' })

/** On the web page, after the first day, from under "…" and from the start screen: your empire as a picture, or the gate to it, and how to install the palace. */
export function Own() {
  const open = useCourt((s) => s.showOwn)
  return open && <Shown to={open} />
}

function Shown({ to }: { to: true | 'install' }) {
  const realm = useCourt((s) => s.realm)
  const own = !!realm && realm.login.toLowerCase() === mine().toLowerCase()
  const [view, go] = useState<'empire' | 'gate' | 'install'>(to === 'install' ? to : own ? 'empire' : 'gate')
  if (view === 'install') return <Install />
  const more = (
    <p className="own__more">
      {view === 'empire' && <button onClick={() => go('gate')}>{t('Başka bir GitHub', 'Another GitHub page')}</button>}
      <button onClick={() => go('install')}>
        <Icon.terminal /> {t('npx ile bilgisayarınıza kurun', 'Install it with npx')}
      </button>
      <a href={REPO} target="_blank" rel="noreferrer">
        <Icon.github /> GitHub
      </a>
    </p>
  )
  return view === 'empire' && realm ? <Empire realm={realm}>{more}</Empire> : <Gate another={own}>{more}</Gate>
}

function Empire({ realm, children }: { realm: Realm; children: React.ReactNode }) {
  return (
    <Picture
      label={t('İmparatorluğunuzu gösterin', 'Show your empire')}
      title={t('İmparatorluğunuz', 'Your empire')}
      alt={empire(realm.login)}
      file={`${realm.login}.jpg`}
      text={boast(realm)}
      draw={() => empireCard(realm)}
      close={close}
    >
      {children}
    </Picture>
  )
}

/** The made-up court, or the one they were sent a link to, is behind them: now their own. `another`: that too. */
function Gate({ another, children }: { another: boolean; children: React.ReactNode }) {
  const name = useName('', true)
  const enter = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.empty && (await name.open())) close()
  }
  return (
    <div className="scrim">
      <form className="welcome gold own" role="dialog" aria-label={t('Kendi imparatorluğunuz', 'Your own empire')} onSubmit={enter}>
        <h1>{another ? t('Başka bir imparatorluk', 'Another empire') : t('Şimdi kendi imparatorluğunuz', 'Now your own empire')}</h1>
        <p>
          {another
            ? t('Bir GitHub adı yazın. Projeleri bu saraya gelir, unutulanlar Cellat’ın önüne dizilir.', 'Write a GitHub name. Its projects come to this palace, and the forgotten ones line up for the Executioner.')
            : t('GitHub adınızı yazın. Projeleriniz bu saraya gelir, unutulanlar Cellat’ın önüne dizilir.', 'Write your GitHub name. Your projects come to this palace, and the forgotten ones line up for the Executioner.')}
        </p>
        {name.field}
        <p role="alert">{name.why}</p>
        <div className="welcome__foot">
          <button className="gbtn gbtn--main" disabled={name.empty || name.asking}>
            {name.asking ? t('Projeler okunuyor…', 'Reading the projects…') : t('Sarayı aç', 'Open the palace')}
          </button>
          <button type="button" className="gbtn" onClick={close}>
            {t('Burada kal', 'Stay here')}
          </button>
        </div>
        {children}
      </form>
    </div>
  )
}

/** How to put your real agents before the throne. */
function Install() {
  const outside = useCourt((s) => s.opening === 'title')
  const [copied, setCopied] = useState(false)
  const copy = () => navigator.clipboard.writeText(COMMAND).then(() => setCopied(true), () => {})
  // a phone has nowhere to type it: it sends the way there to the computer
  const away = touch && !!navigator.share
  const send = () => navigator.share({ title: 'Ottoman Empire', url: REPO }).catch(() => {})
  return (
    <div className="scrim">
      <div className="welcome gold own" role="dialog" aria-label={t('Bilgisayarınıza kurun', 'Install it on your computer')}>
        <h1>{t('Bilgisayarınıza kurun', 'Install it on your computer')}</h1>
        <p>
          {t(
            'Kendi bilgisayarınızda bu salondakiler gerçek Claude Code ajanlarınız olur: sorularını size getirir, emirlerinizi alırlar; Cellat da onları gerçekten durdurur.',
            'On your computer, the people in this hall are your real Claude Code agents: they bring you their questions, take your orders, and the Executioner really stops them.',
          )}
        </p>
        <pre>{COMMAND}</pre>
        <p>
          {away ? t('Bu komut bilgisayarda çalışır: bağlantıyı kendinize gönderin.', 'This runs on a computer: send yourself the link.') : t('Bunu terminale yapıştırın.', 'Paste it into a terminal.')}{' '}
          {t('Node 20 ve Claude Code gerekir. Ücretsiz ve açık kaynak; her şey bilgisayarınızda kalır.', 'You need Node 20 and Claude Code. Free and open source; it all stays on your computer.')}
        </p>
        <div className="welcome__foot">
          <button className="gbtn gbtn--main" onClick={away ? send : copy}>
            {away ? t('Bağlantıyı gönder', 'Send the link') : copied ? t('Kopyalandı', 'Copied') : t('Komutu kopyala', 'Copy the command')}
          </button>
          <a className="gbtn" href={REPO} target="_blank" rel="noreferrer">
            <Icon.github /> {t('GitHub’da gör', 'See it on GitHub')}
          </a>
          <button className="gbtn" onClick={close}>
            {outside ? t('Geri dön', 'Back') : t('Sarayda kal', 'Stay in the palace')}
          </button>
        </div>
      </div>
    </div>
  )
}
