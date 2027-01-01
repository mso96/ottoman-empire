import { useEffect } from 'react'
import { DEMO, touch } from '../env'
import { t } from '../lang'
import { useCourt } from '../store'

const close = () => useCourt.setState({ showHelp: false })

/** How to play, from the start screen and from under "…". */
export function Help() {
  const show = useCourt((s) => s.showHelp)
  useEffect(() => {
    if (!show) return
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [show])
  if (!show) return null
  const foot = (
    <div className="welcome__foot">
      <button className="gbtn gbtn--main" autoFocus onClick={close}>
        {t('Anladım', 'Got it')}
      </button>
    </div>
  )
  const hail = <p className="eyebrow">{t('Hoş geldiniz, Hünkârım', 'Welcome, my Sultan')}</p>
  if (DEMO)
    return (
      <div className="scrim">
        <div className="welcome gold" role="dialog" aria-label={t('Hoş geldiniz', 'Welcome')}>
          {hail}
          <h1>{t('Sultan sizsiniz', 'You are the Sultan')}</h1>
          <p>
            {t(
              'GitHub sayfanız sizin mülkünüz. Sadrazam projelerinizin dökümünü verir, Defterdar her commit’i bir altın sayar, unutulan projeler de Cellat’ın önüne dizilir.',
              'Your GitHub page is your realm. The Grand Vizier reports on your projects, the Treasurer counts a piece of gold for every commit, and the forgotten ones line up for the Executioner.',
            )}
          </p>
          <ul className="keys">
            <li>
              {touch
                ? t(<>Etrafa bakmak için <b>sürükleyin</b>, birini çağırmak için ona <b>dokunun</b>.</>, <><b>Drag</b> to look around, <b>tap</b> someone to call them.</>)
                : t(<>Etrafa bakmak için <b>fareyi oynatın</b>, birini çağırmak için ona <b>tıklayın</b>.</>, <><b>Move the mouse</b> to look around, <b>click</b> someone to call them.</>)}
            </li>
            <li>{t(`${touch ? 'Solda' : 'Köşede'} sizi dört iş bekliyor. Beş dakika kadar sürer.`, `Four deeds wait for you ${touch ? 'on the left' : 'in the corner'}. It takes about five minutes.`)}</li>
            <li>{t('Yalnız herkese açık sayfa okunur, GitHub’da hiçbir şey değişmez. Adınızdan başka hiçbir şey bu sayfadan çıkmaz.', 'Only the public page is read, and nothing changes on GitHub. Apart from the name, nothing you write leaves this page.')}</li>
          </ul>
          {foot}
        </div>
      </div>
    )
  return (
    <div className="scrim">
      <div className="welcome gold" role="dialog" aria-label={t('Hoş geldiniz', 'Welcome')}>
        {hail}
        <h1>{t('Divan sizi bekliyor', 'The council awaits')}</h1>
        <p>{t('Tahtta siz oturuyorsunuz. Bütün ajanlarınız bu salonda, size hesap vermeye hazır.', 'You sit on the throne. Every agent of yours stands in this hall, ready to report.')}</p>
        <ul className="keys">
          {t(
            <>
              <li>
                Etrafa bakmak için <kbd>fareyi oynatın</kbd>, yaklaşmak için <kbd>tekerleği</kbd> çevirin.
              </li>
              <li>
                Gezmek için <b>Ayağa kalk</b>: <kbd>W A S D</kbd> ile yürüyün, sürükleyip bakın, <kbd>Shift</kbd> ile hızlanın, kapıda <kbd>E</kbd>’ye basın.
              </li>
              <li>Birine tıklayın: tahtın önüne gelir, işini anlatır, onunla konuşursunuz.</li>
              <li>
                <kbd>M</kbd>’ye basıp insanla konuşur gibi konuşun. Emriniz ancak <i>evet</i> derseniz gider.
              </li>
              <li>
                Cevabınızı bekleyen ajan bir <b>arz</b> getirir. <i>Olur</i> ya da <i>olmaz</i> deyin veya düğmesine basın.
              </li>
              <li>Biri öne çıkıp eğiliyorsa size haberi vardır.</li>
              <li>
                <b>Divan</b> herkesi toplar. <b>Ferman</b>, paylaşabileceğiniz bir emri mühürler.
              </li>
              <li>Kâtip fikir fısıldar: ferman edin ya da Cellat’a verin.</li>
              <li>
                <kbd>F</kbd> ferman · <kbd>V</kbd> divan · <kbd>Esc</kbd> huzurdan gönder
              </li>
            </>,
            <>
              <li>
                <kbd>Move the mouse</kbd> to look around, <kbd>Scroll</kbd> to lean in.
              </li>
              <li>
                <b>Stand up</b> to walk: <kbd>W A S D</kbd> to move, drag to look, <kbd>Shift</kbd> to hurry, <kbd>E</kbd> at a door.
              </li>
              <li>Click anyone to summon them before the throne for their report, or to speak with them.</li>
              <li>
                Press <kbd>M</kbd> and talk with them as you would with people. An order is only sent when you say <i>yes</i>.
              </li>
              <li>
                An agent waiting for your answer brings it as a <b>petition</b>. Say or press <i>yes</i> or <i>no</i>.
              </li>
              <li>When someone steps forward and bows, they have news.</li>
              <li>
                <b>Council</b> calls everyone together. <b>Decree</b> seals an order you can share.
              </li>
              <li>The Scribe whispers ideas: decree them, or hand them to the Executioner.</li>
              <li>
                <kbd>F</kbd> decree · <kbd>V</kbd> council · <kbd>Esc</kbd> dismiss
              </li>
            </>,
          )}
        </ul>
        {foot}
      </div>
    </div>
  )
}
