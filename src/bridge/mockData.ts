import { t } from '../lang'
import type { AgentSnapshot, Idea, Petition, Report, Status, Subject } from '../types'

// The made-up court, in the language of the palace. On the web page what is said aloud here is recorded (src/demoLines.ts).

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

let n = 0
export const uid = (p = 'm') => `${p}_${Date.now().toString(36)}_${(n++).toString(36)}`

function snap(id: string, status: Status, note: string, report: Report, opener: string): AgentSnapshot {
  return {
    id,
    status,
    note,
    report,
    chat: [{ id: uid(), from: 'agent', text: opener, at: ago(12) }],
  }
}

export function initialSnapshots(): AgentSnapshot[] {
  return [
    snap(
      'sadrazam',
      'waiting',
      t('İki konuda sözünüzü bekliyor', 'Needs your nod on 2 items'),
      {
        title: t('Sarayın hâli', 'State of the court'),
        updatedAt: ago(8),
        summary: t('Altı kişiden dördü iş başında. İki karar sizi bekliyor.', 'Four of six are busy. Two decisions wait for you.'),
        bullets: [
          t('Bahar fiyat denemesine onay verin (Defterdar da Müneccimbaşı da uygun buluyor).', 'Approve the spring pricing test (the Treasurer and the Astrologer agree).'),
          t('Yeni tanıtımın şehrini seçin: İstanbul mu, Berlin mi?', 'Pick the launch city for the next marketing push: Istanbul or Berlin.'),
          t('Cellat 6 bayat işi kaldırdı; bekleyen liste yüzde 18 hafifledi.', 'The Executioner retired 6 stale tasks; the backlog is 18% lighter.'),
          t('Mimar Sinan 1.8 sürümünü bitirdi; bu sabahtan beri yayında.', 'Architect Sinan shipped build 1.8; live since this morning.'),
        ],
        metrics: [
          { label: t('Açık iş', 'Tasks open'), value: '41', delta: '-9', up: true },
          { label: t('Sizi bekleyen', 'Waiting on you'), value: '2' },
          { label: t('Bugün biten', 'Done today'), value: '17', delta: '+5', up: true },
        ],
      },
      t('Hünkârım, saray düzen içinde. Divandan önce iki konuda sözünüzü bekliyoruz.', 'My Sultan, the court is in order. Two matters need your word before the council.'),
    ),
    snap(
      'katip',
      'working',
      t('Gününüzü hazırlıyor', 'Drafting your day'),
      {
        title: t('Gününüz', 'Your day'),
        updatedAt: ago(3),
        summary: t('Üç görüşmeniz, bir teslim gününüz ve cevap bekleyen iki mektubunuz var.', 'You have three meetings, one deadline and two letters to answer.'),
        bullets: [
          t('14.00 yatırımcı görüşmesi (notlar hazır).', '14:00 investor call (notes ready in your scroll).'),
          t('Marka yenilemesi için tasarım ajansına cevap verin.', 'Reply to the design agency about the brand refresh.'),
          t('Vergi beyanı cumaya kadar; rakamlar Defterdar’da.', 'Tax filing due Friday; the Treasurer has the numbers.'),
          t('Annenizin doğum gününe 4 gün var.', 'Your mother’s birthday is in 4 days.'),
        ],
      },
      t('Hünkârım, üç hatırlatmam ve bir fikrim var.', 'My Sultan, I have three reminders and one idea for you.'),
    ),
    snap(
      'defterdar',
      'working',
      t('Aralık defterini kapatıyor', 'Closing December books'),
      {
        title: t('Hazine', 'Treasury'),
        updatedAt: ago(15),
        summary: t('Aralık geliri 18,4 bin dolar; kasımdan yüzde 21 fazla. Paramız 19 ay yeter.', 'December revenue is $18.4k, up 21% on November. Runway: 19 months.'),
        bullets: [
          t('Yeni aboneliklerin yüzde 58’i yıllık.', 'Annual plans are 58% of new subscriptions.'),
          t('İade oranı yüzde 1,9 (iyi).', 'Refunds 1.9% (healthy).'),
          t('Çeviriden sonra en hızlı Türkiye ve Almanya büyüdü.', 'Turkey and Germany grew fastest after localization.'),
        ],
        metrics: [
          { label: t('Aylık gelir', 'MRR'), value: t('18,4 bin $', '$18.4k'), delta: t('+%21', '+21%'), up: true },
          { label: t('Ödeyenler', 'Paying users'), value: t('2.310', '2,310'), delta: '+312', up: true },
          { label: t('Ayrılanlar', 'Churn'), value: t('%3,1', '3.1%'), delta: t('-0,4', '-0.4'), up: true },
          { label: t('Yeter', 'Runway'), value: t('19 ay', '19 mo') },
        ],
        series: { label: t('Aylara göre gelir (bin $)', 'Revenue by month ($k)'), values: [6.1, 7.4, 8.2, 9.9, 11.3, 12.0, 13.6, 15.2, 18.4], unit: 'k' },
      },
      t('Sandıklar geçen aydan dolu, Hünkârım. Bu ay 18,4 bin altın girdi.', 'The coffers are fuller than last moon, my Sultan. 18.4 thousand gold this month.'),
    ),
    snap(
      'cellat',
      'working',
      t('Baltasını biliyor', 'Sharpening the blade'),
      {
        title: t('İnfazlar', 'Executions'),
        updatedAt: ago(25),
        summary: t('Bu hafta yirmi üç hatanın kellesi gitti. Dördü hâlâ kaçak, hiçbiri tehlikeli değil.', '23 bugs executed this week. 4 still at large, none critical.'),
        bullets: [
          t('İnfaz edildi: 4K videolarda donan dışa aktarma (1.8 ile düzeldi).', 'Executed: export freezes on 4K clips (fixed in 1.8).'),
          t('İnfaz edildi: 60 gündür kimsenin dokunmadığı 6 bayat iş.', 'Executed: 6 stale tasks nobody touched in 60 days.'),
          t('Kaçak: arada bir şaşan ödeme testi, iPad’de kayan altyazı.', 'At large: flaky payment test, caption drift on iPad.'),
        ],
        metrics: [
          { label: t('İnfaz (7 gün)', 'Executed (7d)'), value: '23', delta: '+8', up: true },
          { label: t('Kaçak', 'At large'), value: '4', delta: '-3', up: true },
          { label: t('Geçen test', 'Test pass'), value: t('%98,7', '98.7%') },
        ],
      },
      t('Hatanın adını söyleyin Hünkârım, kellesi sizindir.', 'Name the bug, my Sultan, and its head is yours.'),
    ),
    snap(
      'mimar',
      'working',
      t('1.8 sürümünün taşlarını diziyor', 'Laying the stones of build 1.8'),
      {
        title: t('Yapı işleri', 'Building works'),
        updatedAt: ago(40),
        summary: t('1.8 sürümü hazır: dışa aktarma iki kat hızlandı. Sırada Rasathane var.', 'Build 1.8 is ready: exports are twice as fast. The Observatory is next.'),
        bullets: [
          t('Bütün hafta yüzde 99,98 ayakta kaldık.', 'Uptime held at 99.98% all week.'),
          t('Yeni bir oda çiziyorum: Müneccimbaşı için Rasathane.', 'Drafting plans for a new room: the Observatory, for the Astrologer.'),
          t('Artık her ajan Sadrazam’a günlük rapor yazıyor.', 'Each agent now writes a daily report to the Grand Vizier.'),
        ],
        metrics: [
          { label: t('Ajan', 'Agents'), value: '6' },
          { label: t('Oda', 'Rooms'), value: '4' },
        ],
      },
      t('Her ajanın temeli sağlam, Hünkârım. Söyleyin, ne yapayım?', 'Every agent stands on a good foundation, my Sultan. Tell me what to build.'),
    ),
    snap(
      'muneccim',
      'done',
      t('Haftanın alametleri hazır', 'Weekly omens ready'),
      {
        title: t('Alametler ve X’ten haberler', 'Omens & news from X'),
        updatedAt: ago(10),
        summary: t('Yıldızlar bu ay kısa, dikey anlatım videolarından yana. İki rakip yapay zekâlı kurgu uygulaması çıkardı.', 'The stars favor short vertical tutorials this month. Two rivals launched AI editors.'),
        bullets: [
          t('“Sessiz vlog” kurguları bu hafta X ve TikTok’ta yüzde 140 arttı.', '“Silent vlog” edits are up 140% this week on X and TikTok.'),
          t('Bir rakip fiyatını yüzde 30 artırdı; kullanıcıları başka uygulama arıyor.', 'A rival raised prices 30%; their users are asking for alternatives.'),
          t('Herkes dolgu sözcüklerini nasıl sileceğini soruyor; bizde var, bilen az.', 'People keep asking how to remove filler words; our feature is barely known.'),
        ],
        metrics: [
          { label: t('Anılma (7 gün)', 'Mentions (7d)'), value: t('1.204', '1,204'), delta: t('+%33', '+33%'), up: true },
          { label: t('Hava', 'Sentiment'), value: t('%78 sıcak', '78% warm') },
        ],
      },
      t('Göğü de akışı da okudum Hünkârım. İkisi de aynı yeri gösteriyor.', 'I have read the sky and the timeline, my Sultan. Both point the same way.'),
    ),
  ]
}

export const ideas = (): Omit<Idea, 'id'>[] => [
  { text: t('İlk 500 kişiye yıllık planı yüzde 40 indirimle sunalım.', 'Offer a yearly plan at 40% off for the first 500 people.'), why: t('Yeni satışların yüzde 58’i zaten yıllık.', 'Annual plans are already 58% of new sales.'), suggestedFor: 'defterdar' },
  { text: t('Dolgu sözcüklerini silmeyi 9 saniyelik bir videoda gösterelim.', 'Turn the filler-word demo into a 9-second reel.'), why: t('Müneccimbaşı, X’te bunu soranları görüyor.', 'The Astrologer sees people asking for it on X.'), suggestedFor: 'muneccim' },
  { text: t('Ramazandan önce Arapçayı ekleyelim.', 'Add Arabic before Ramadan.'), why: t('Ramazan akşamları Körfez’de kullanım ikiye katlanıyor.', 'Usage in the Gulf doubles during Ramadan evenings.'), suggestedFor: 'mimar' },
  { text: t('Her perşembe içerik üreticileriyle sohbet saati yapalım.', 'Hold office hours for creators every Thursday.'), why: t('Bizimle konuşanlar üç kat fazla paylaşıyor.', 'Creators who talk to us post 3x more.'), suggestedFor: 'muneccim' },
  { text: t('App Store yorumlarına cevap yazan bir ajan kuralım.', 'Build an agent that answers App Store reviews.'), why: t('61 yorum cevapsız duruyor.', '61 reviews are unanswered.'), suggestedFor: 'mimar' },
  { text: t('Masaüstü sürümünü öldürelim.', 'Kill the desktop version.'), why: t('Kullanımın yüzde 2’si, hataların yüzde 20’si.', '2% of usage, 20% of the bug reports.'), suggestedFor: 'cellat' },
  { text: t('Kullanıcılara her hafta sizin ağzınızdan bir mektup yazalım.', 'Write a weekly letter to users in your own voice.'), why: t('Kurucunun yazdığı mektuplar iki kat çok açılıyor.', 'Founder letters get twice the opens.'), suggestedFor: 'sadrazam' },
  { text: t('Kurulumun üçüncü adımında vazgeçenlere bir mektup gönderelim.', 'Send an email to people who abandoned onboarding at step 3.'), why: t('Çoğu aynı adımda bırakıyor.', 'Most of them leave at the same step.'), suggestedFor: 'sadrazam' },
  { text: t('Diş hekiminden randevu alalım; 11 ay oldu.', 'Book the dentist; it has been 11 months.'), why: t('Hatırlatmamı siz istemiştiniz.', 'You asked me to remind you.'), suggestedFor: 'katip' },
]

export const notices = (): { agentId: string; title: string; body: string }[] => [
  { agentId: 'defterdar', title: t('Rekor gün', 'A new record day'), body: t('Bugün 1.140 dolar girdi; şimdiye kadarki en iyi gün.', 'More than a thousand dollars came in today, the best day ever.') },
  { agentId: 'mimar', title: t('1.8 sürümü yayında', 'Build 1.8 is live'), body: t('Herkese ulaştı. Şimdiye kadar tek çökme yok.', 'Rolled out to 100%. No crashes so far.') },
  { agentId: 'muneccim', title: t('X’ten bir alamet', 'Omen from X'), body: t('900 bin takipçisi olan biri uygulamayı övdü.', 'A creator with 900k followers just praised the app.') },
  { agentId: 'cellat', title: t('Bir hata infaz edildi', 'Bug executed'), body: t('iPad’de kayan altyazı artık yok.', 'The caption drift on iPad is dead.') },
  { agentId: 'muneccim', title: t('Video hazır', 'Reel ready'), body: t('“Dokuz saniyede önce ve sonra” onayınızı bekliyor.', '“Before and after in 9 seconds” is ready for your eye.') },
  { agentId: 'muneccim', title: t('Tanıtımda eşik aşıldı', 'Campaign milestone'), body: t('Bu hafta 10 bin kişi yükledi.', '10,000 installs this week.') },
]

/** Mock posts on X that mention the product; the court reacts to them. */
export const mentions = (): { author: string; text: string }[] => [
  { author: '@editsbymira', text: t('bu uygulama podcast’imdeki bütün "ııı"ları 4 saniyede sildi. büyü gibi', 'this app removed every "um" from my podcast in 4 seconds. witchcraft') },
  { author: '@grumpydev', text: t('dışa aktarırken iPad’imde iki kere çöktü. hiç hoş değil.', 'export crashed twice on my iPad. not great.') },
  { author: '@creatorweekly', text: t('Yılın en iyi 5 kurgu uygulaması; 2 numara sizi şaşırtacak', 'Top 5 editing apps of the year, #2 will surprise you') },
  { author: '@lina_films', text: t('buna iki katını verirdim. aman duymasınlar.', 'I would pay double for this. do not tell them.') },
]
export const mentionTitle = (author: string) => t(`X’te ${author} yazmış`, `${author} on X`)

export const divanLines = (): Record<string, string[]> => ({
  sadrazam: [t('Saray düzen içinde. İki konuda sözünüzü bekliyoruz.', 'The court is in order. Two matters need your word.'), t('Şafaktan beri 17 iş kapattık.', 'We closed 17 tasks since dawn.')],
  mimar: [t('1.8 sürümü bu gece çıkıyor; dışa aktarma iki kat hızlı.', 'Build 1.8 ships tonight; exports are twice as fast.'), t('Bütün hafta bir an bile durmadık.', 'Uptime held at 99.98% all week.')],
  defterdar: [t('Gelir bu ay yüzde 21 arttı, on sekiz bin doları geçti.', 'Revenue is up 21% this month, past eighteen thousand dollars.'), t('Paramız 19 ay yeter.', 'Runway is 19 months.')],
  muneccim: [t('Kısa anlatım videoları yükseliyor; bir rakip fiyat artırdı.', 'Short tutorials are rising; a rival raised prices.'), t('Bu hafta adımız üçte bir daha çok anıldı.', 'Mentions are up a third this week.')],
})
export const divanDecisions = () => [
  t('1.8 sürümünü bu gece çıkaralım.', 'Ship build 1.8 tonight.'),
  t('Şablon galerisine gelecek dönem başlayalım.', 'Start the templates gallery next sprint.'),
  t('Yıllık plan indirimini iki hafta deneyelim.', 'Test the yearly plan discount for two weeks.'),
]
export const divanSummary = () => t('Ülke için iyi bir gün: gelir yüzde 21 arttı, 1.8 hazır, sırada şablonlar var. Üç karar mührünüzü bekliyor.', 'A good day for the realm: revenue up 21%, build 1.8 ready, templates next. Three decisions wait for your seal.')

/** They never say the Sultan's own words back. */
export function repliesOf(id: string): string[] {
  const own: Record<string, string[]> = {
    cellat: [t('Akşama kalmaz, kellesi gider.', 'Its head will roll by nightfall.'), t('Bitmiş bilin, Hünkârım.', 'Consider it executed.')],
    defterdar: [t('İki kere sayar, size söylerim.', 'I will count it twice and tell you the number.'), t('Yarın defterde görürsünüz, Hünkârım.', 'The ledger will show it by tomorrow.')],
    katip: [t('Yazdım, Hünkârım. Size hatırlatırım.', 'Written down, my Sultan. I will remind you.'), t('Defterinize işledim.', 'Noted in your scroll.')],
    muneccim: [t('Yıldızlara da akışa da bakarım.', 'I will consult the stars and the timeline.'), t('Akşama alametler hazır olur.', 'The omens will be in by dusk.')],
  }
  return own[id] ?? [t('Emredersiniz, Hünkârım.', 'As you command, my Sultan.'), t('Akşam ezanından önce biter.', 'It will be done before the evening call to prayer.'), id === 'sadrazam' ? t('Ben takip ederim, Hünkârım.', 'I will see to it myself, my Sultan.') : t('Bitince Sadrazam’a haber ederim.', 'I will report back to the Grand Vizier.')]
}
export function mockReply(agentId: string): string {
  const pool = repliesOf(agentId)
  return pool[Math.floor(Math.random() * pool.length)]
}

export const demoPetitions = (): Petition[] => [
  { id: 'p1', agentId: 'mimar', from: t('yeni sürüm', 'the new build'), text: t('Yeni sürüm hazır. Mağazaya göndereyim mi?', 'The new version is ready. Shall I send it to the store?'), context: t('Bütün testler geçti. İki ekran yeni.', 'Every test passed. Two screens are new.'), yesNo: true, at: ago(6) },
  { id: 'p2', agentId: 'defterdar', from: t('fiyatlar', 'pricing'), text: t('Yıllık plan için hangi fiyatı deneyelim?', 'Which price shall we try for the yearly plan?'), context: t('Üçü hazır: 29, 39 ve 49 dolar.', 'Three are ready: 29, 39 and 49 dollars.'), yesNo: false, at: ago(4) },
]

export const subjects = (): Subject[] =>
  (
    [
      ['m1', 'Claude', t('yeni sürüm', 'new-build'), t('1.8 yayına hazırlanıyor', 'Release 1.8'), 'mimar', 'working'],
      ['m2', 'Codex', t('fiyatlar', 'pricing'), t('Denenecek üç fiyat', 'Three prices to test'), 'defterdar', 'idle'],
      ['m3', 'Claude', t('akım takibi', 'trend-watch'), t('Herkes ne paylaşıyor', 'What people post about'), 'muneccim', 'done'],
      ['m4', 'Codex', t('ufak düzeltmeler', 'small-fixes'), t('Her seferinde bir hata', 'One bug at a time'), null, 'working'],
      ['m5', 'Gemini', t('eski site', 'Old Landing Page'), t('Sitenin ilk taslağı', 'First draft of the site'), null, 'idle'],
    ] as const
  ).map(([sessionId, agent, workspace, title, seat, status]) => ({ sessionId, agent, workspace, title, seat, status, name: `${agent} · ${workspace}`, away: false }))
