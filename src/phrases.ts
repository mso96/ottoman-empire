import { t } from './lang'

// What the court says in set words. On the web page all of it is recorded beforehand (src/demoLines.ts), so after a
// change here run tools/record-demo.mjs again.

/** @someone is read as a name */
const aloud = (text: string) => text.replace(/@(?=\w)/g, '')

export const SAY = {
  // the Sultan
  behead: () => t('Kellesini alın!', 'Off with his head!'),
  decree: () => t('Ferman olsun!', 'So be it decreed!'),
  open: () => t('Konuşun. Divan açıktır.', 'Speak. The council is open.'),

  // whoever stands before the throne
  hail: (text: string) => t(`Hünkârım. ${aloud(text)}`, `My Sultan. ${aloud(text)}`),
  obey: () => t('Ferman başım üstüne, Hünkârım!', 'Your word is my command, my Sultan!'),
  gladly: () => t('Ferman başım üstüne, Hünkârım!', 'It shall be done, my Sultan!'),
  asYouSay: () => t('Nasıl buyurursanız, Hünkârım.', 'As you say, my Sultan.'),
  /** `from`: the one who speaks carries somebody else's question */
  petition: (text: string, from?: string) => (from ? t(`Hünkârım, ${from} arz eder. ${text}`, `My Sultan, a petition from ${from}. ${text}`) : t(`Hünkârım, arzım var. ${text}`, `My Sultan, a petition. ${text}`)),
  idea: (text: string) => t(`Hünkârım, bir fikrim var. ${text}`, `My Sultan, a thought. ${text}`),
  dismissed: () => t('Nasıl isterseniz, Hünkârım. Divan dağılmıştır.', 'As you wish, my Sultan. The council is dismissed.'),

  // the Cellat
  blow: () => t('Emredersiniz.', 'As you command.'),
  rests: (who: string) => t(`Hünkârım, ${who} zaten dinleniyor. Durduracak iş yok.`, `There is nothing to stop, my Sultan. ${who} is already at rest.`),
  stop: (who: string) => t(`Hünkârım, ${who} işini bıraksın mı?`, `Shall ${who} put down its work, my Sultan?`),
  remove: (who: string) => t(`Hünkârım, ${who} saraydan gidecek. Kellesini alayım mı?`, `My Sultan, ${who} leaves the palace. Shall I take its head?`),
  spared: () => t('Canı bağışlandı, Hünkârım.', 'Its life is spared, my Sultan.'),
}

/** Only on the web page, whose court is made up. */
export const DEMO_SAY = {
  welcome: () => t('Hoş geldiniz, Hünkârım. Saray iş başında, iki arz da cevabınızı bekliyor.', 'Welcome, my Sultan. Your court is at work, and two petitions wait for your word.'),
  treasury: () => t('Ajanlarınızın harcadığı her token bir altın olur, Hünkârım. Bu gece sandıklar ağır.', 'Every token your agents spend becomes a piece of gold, my Sultan. The chests are heavy tonight.'),
  full: () => t('Bir iş daha bitti, Hünkârım! Hazineniz dolup taşıyor.', 'Another round of work is done, my Sultan! Your treasury overflows.'),
  done: () => ({ title: t('Emriniz yerine geldi', 'Your order is carried out'), body: t('Yapıldı, denendi, yayında. Yeni emrinizi bekliyorum.', 'It is built, tested and live. I await your next word.') }),
  after: () => t('Bitti. Saray bir kelle hafifledi.', 'It is done. The court is lighter by one head.'),
}
