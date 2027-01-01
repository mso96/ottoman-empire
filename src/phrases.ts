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

/** "ada Empire": the name stays as it is written, without endings */
export const empire = (login: string) => t(`${login} İmparatorluğu`, `${login} Empire`)

/** On the web page, when a GitHub page fills the palace. The names and numbers stand written under these words. */
export const REALM_SAY = {
  // the Sadrazam
  realm: () => t('Hünkârım, mülkünüzün dökümü budur.', 'My Sultan, this is the state of your realm.'),
  campaign: () => t('Hünkârım, asker hazır. Yeni bir sefere çıkalım mı?', 'My Sultan, the men are ready. Shall we set out on a new campaign?'),
  // the Defterdar
  treasury: () => t('Hünkârım, her emeğiniz bir altın olmuş.', 'My Sultan, every piece of your work has turned to gold.'),
  // Mimar Sinan
  site: () => t('Hünkârım, ustalarım en son burada çalıştı.', 'My Sultan, this is where my builders last worked.'),
  goOn: () => t('Hünkârım, ustalar hazır. Bu yapıya devam edelim mi?', 'My Sultan, the builders are ready. Shall we go on with this one?'),
  // the Müneccimbaşı
  stars: () => t('Hünkârım, göğünüzün en parlak yıldızı bu.', 'My Sultan, this is the brightest star in your sky.'),
  dark: () => t('Hünkârım, göğünüz henüz karanlık. Yıldızlar sabır ister.', 'My Sultan, your sky is still dark. Stars ask for patience.'),
  // the Kâtip
  gaps: () => t('Hünkârım, defterde adı olan ama sözü olmayan işler var.', 'My Sultan, some works in your books have a name, and not a word about them.'),
  clean: () => t('Hünkârım, defterleriniz tertemiz. Her işin sözü yazılı.', 'My Sultan, your books are spotless. Every work has its words.'),
  trouble: () => t('Hünkârım, kapıda bir dertli var. Çare bulalım mı?', 'My Sultan, someone is at the gate with a trouble. Shall we help them?'),
  nameless: () => t('Hünkârım, bu işin ne olduğunu kimse bilmiyor. Bir satır yazalım mı?', 'My Sultan, nobody can tell what this work is. Shall we write a line about it?'),
  thought: () => t('Hünkârım, bir fikrim var.', 'My Sultan, I have a thought.'),
  // the Cellat
  block: () => t('Hünkârım, bunlara çoktandır el sürmediniz. Kütük hazır.', 'My Sultan, you have not touched these in a long time. The block is ready.'),
  alive: () => t('Hünkârım, hepsi yaşıyor. Yine de kütük hazır.', 'My Sultan, they are all alive. Still, the block is ready.'),
  ask: () => t('Hünkârım, kellesini alayım mı?', 'My Sultan, shall I take its head?'),
}

/** Only on the web page, whose court is made up. */
export const DEMO_SAY = {
  welcome: () => t('Hoş geldiniz, Hünkârım. Saray iş başında, iki arz da cevabınızı bekliyor.', 'Welcome, my Sultan. Your court is at work, and two petitions wait for your word.'),
  treasury: () => t('Ajanlarınızın harcadığı her token bir altın olur, Hünkârım. Bu gece sandıklar ağır.', 'Every token your agents spend becomes a piece of gold, my Sultan. The chests are heavy tonight.'),
  full: () => t('Bir iş daha bitti, Hünkârım! Hazineniz dolup taşıyor.', 'Another round of work is done, my Sultan! Your treasury overflows.'),
  done: () => ({ title: t('Emriniz yerine geldi', 'Your order is carried out'), body: t('Yapıldı, denendi, yayında. Yeni emrinizi bekliyorum.', 'It is built, tested and live. I await your next word.') }),
  after: () => t('Bitti. Saray bir kelle hafifledi.', 'It is done. The court is lighter by one head.'),
}
