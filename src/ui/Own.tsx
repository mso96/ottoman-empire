import { useState } from 'react'
import { t } from '../lang'
import { useCourt } from '../store'

const REPO = 'https://github.com/mso96/ottoman-empire'
const COMMAND = `npx ${REPO}/releases/latest/download/ottoman-empire.tgz`

/** On the web page: how to put your own agents before the throne. */
export function Own() {
  const open = useCourt((s) => s.showOwn)
  const set = useCourt((s) => s.set)
  const [copied, setCopied] = useState(false)
  if (!open) return null
  const copy = () => navigator.clipboard.writeText(COMMAND).then(() => setCopied(true), () => {})
  return (
    <div className="scrim">
      <div className="welcome gold own" role="dialog" aria-label={t('Kendi ajanlarınızı yönetin', 'Rule your own agents')}>
        <p className="eyebrow">{t('İmparatorluk sizin', 'The empire is yours')}</p>
        <h1>{t('Şimdi kendi ajanlarınızı yönetin', 'Now rule your own agents')}</h1>
        <p>
          {t(
            'Bu saray uydurmaydı. Kendi bilgisayarınızda bu salondakiler gerçek Claude Code ajanlarınız olur: sorularını size getirir, emirlerinizi alırlar; Cellat da onları gerçekten durdurur.',
            'This court was made up. On your computer, the people in this hall are your real Claude Code agents: they bring you their questions, take your orders, and the Executioner really stops them.',
          )}
        </p>
        <pre>{COMMAND}</pre>
        <p>{t('Bunu terminale yapıştırın. Node 20 ve Claude Code gerekir. Ücretsiz ve açık kaynak; her şey bilgisayarınızda kalır.', 'Paste it into a terminal. You need Node 20 and Claude Code. Free and open source; it all stays on your computer.')}</p>
        <div className="welcome__foot">
          <button className="gbtn gbtn--main" onClick={copy}>
            {copied ? t('Kopyalandı', 'Copied') : t('Komutu kopyala', 'Copy the command')}
          </button>
          <a className="gbtn" href={REPO} target="_blank" rel="noreferrer">
            {t('GitHub’da gör', 'See it on GitHub')}
          </a>
          <button className="gbtn" onClick={() => set({ showOwn: false })}>
            {t('Sarayda kal', 'Stay in the palace')}
          </button>
        </div>
      </div>
    </div>
  )
}
