import test from 'node:test'
import assert from 'node:assert/strict'
import { agreed, alreadySaid, asksState, concerned, isQuestion, sentenceOf, understand, verdict, withoutNo } from './orders.ts'

test('orders find their courtier and keep their words', () => {
  const o = (s) => { const h = understand(s); return [h.kind, h.to, h.text] }
  assert.deepEqual(o('Mimar, şu hatayı düzelt.'), ['order', 'mimar', 'Şu hatayı düzelt.'])
  assert.deepEqual(o('Mimar Sinan testleri koş'), ['order', 'mimar', 'Testleri koş'])
  assert.deepEqual(o("Defterdar'a söyle, geliri say."), ['order', 'defterdar', 'Söyle, geliri say.'])
  assert.deepEqual(o('Müneccimbaşı, API anahtarını İstanbul için kontrol et'), ['order', 'muneccim', 'API anahtarını İstanbul için kontrol et'])
  assert.deepEqual(o('Katip yaz bunu'), ['order', 'katip', 'Yaz bunu'])
  assert.deepEqual(o('İkinci sayfayı düzelt'), ['order', null, 'İkinci sayfayı düzelt'])
  assert.deepEqual(o('Mimariyi anlat'), ['order', null, 'Mimariyi anlat'])
  assert.deepEqual(o('Vezirköprü sayfasını ekle'), ['order', null, 'Vezirköprü sayfasını ekle'])
})
test('names alone call them, set phrases move the court', () => {
  assert.deepEqual(understand('Mimar!'), { kind: 'summon', to: 'mimar' })
  assert.deepEqual(understand('Kâtip, buraya gel.'), { kind: 'summon', to: 'katip' })
  assert.equal(understand('Divanı topla.').kind, 'divan')
  assert.equal(understand('Dağılın!').kind, 'disperse')
  assert.equal(understand('Divanı topla ve raporu yaz').kind, 'order')
})
test('only a plain yes is a yes', () => {
  for (const s of ['Evet.', 'Olur, gönder.', 'Ferman olsun!', 'Tamam, onayla'.slice(0, 5), 'Yes, go ahead', 'Do it']) assert.equal(verdict(s), 'yes', s)
  for (const s of ['Hayır.', 'Olmaz!', 'Gönderme.', 'Yapma', 'Vazgeç', "Don't do it", 'İptal et']) assert.equal(verdict(s), 'no', s)
  for (const s of ['Evet ama önce testleri koş', 'Hayır, mavi olsun', 'Belki', '', 'Evet hayır', 'Lütfen', 'O']) assert.equal(verdict(s), null, s)
  assert.equal(withoutNo('Hayır, mavi yap.'), 'mavi yap.')
})

test('the Cellat is only given heads that were named', () => {
  const a = (seat, workspace, agent, status = 'done', away = false) => ({ seat, workspace, title: `Work on ${workspace}`, agent, status, away })
  const all = [a('mimar', 'saray', 'Claude', 'working'), a('muneccim', 'paperboat', 'Claude'), a(null, 'micro', 'Codex', 'idle'), a('katip', 'Map App', 'Claude', 'idle'), a('defterdar', 'Site', 'Claude'), a('cellat', 'Site', 'Claude'), a(null, 'gone', 'Grok', 'idle', true)]
  const s = (t, here) => { const r = sentenceOf(t, all, here); return r && [r.act, r.on.map((x) => x.workspace), r.unclear] }
  assert.deepEqual(s("Cellat, Mimar'ı durdur."), ['stop', ['saray'], []])
  assert.deepEqual(s("Mimar'ı durdur!"), ['stop', ['saray'], []])
  assert.deepEqual(s("Micro'yu sil."), ['remove', ['micro'], []])
  assert.deepEqual(s("Micro ve Map App'i silelim"), ['remove', ['micro', 'Map App'], []])
  assert.deepEqual(s("Paper Boat'in kellesini al"), ['head', ['paperboat'], []])
  assert.deepEqual(s('delete micro'), ['remove', ['micro'], []])
  assert.deepEqual(s("Codex'i sil"), ['remove', ['micro'], []])
  assert.deepEqual(s('Boşta olanları sil'), ['remove', ['micro', 'Map App'], []])
  // work, not a head
  for (const t of ['Mimar, şu dosyayı sil', 'Mimar, testleri durdur', "Micro sayfasındaki butonu sil", 'Sil', 'Dur', 'Şunu sil', "Site'ı sil", "Gone'u sil", 'Cellat, testleri koş']) assert.equal(s(t), null, t)
  // he asks back
  assert.deepEqual(s("Cellat, Site'ı sil"), ['remove', [], ["site'ı"]])
  assert.deepEqual(s("bilinmeyeni sil", true), ['remove', [], ['bilinmeyeni']])
})

test('questions are answered, not sent on as orders', () => {
  const k = (s) => { const h = understand(s); return h.kind === 'report' ? `report:${h.to}` : h.kind }
  for (const s of ['Anlatın bakalım, bugün ne yaptınız?', 'Anlatın bakalım. Bugün naptınız?', 'Bugün ne yaptınız diyorum', 'Neler yaptınız?', 'Anlatın bakalım', 'İşler ne durumda?', 'İşler nasıl gidiyor?', 'Rapor verin.', 'Ne haber?', 'Bugün neler oldu', 'Hadi anlatın beyler', 'Durum ne?', 'Ne yapıyorsunuz?', 'What did you guys do today?']) assert.equal(k(s), 'report:null', s)
  for (const s of ['Mimar, bugün ne yaptın?', 'Anlat bakalım Mimar', 'Mimar Sinan ne durumdasın', 'Söyle bakalım Mimar, bitti mi?']) assert.equal(k(s), 'report:mimar', s)
  assert.equal(k('Kim çalışıyor?'), 'realm')
  assert.equal(k('Kaç ajan var?'), 'realm')
  assert.equal(k('Hazine ne durumda?'), 'gold')
  assert.equal(k('Kaç iş bitti?'), 'gold')
  assert.equal(k('Hazine sayfasını düzelt'), 'order')
  assert.equal(k('Selam!'), 'greet')
  assert.equal(k('Aferin'), 'praise')
  assert.equal(k('Susun!'), 'hush')
  for (const s of ["Mimar, bugün ne yaptığını README'ye yaz", 'Mimar, rapor sayfasını düzelt', 'Ne yaptınız sayfasını sil', 'Durum çubuğunu ekle', 'Mimar, selam yazısını değiştir']) assert.equal(k(s), 'order', s)
})

test('the one whose work it is comes to answer', () => {
  const people = [
    { id: 'mimar', name: 'saray|Ottoman palace 3D agent dashboard', said: ['Mikrofon artık M tuşunda.', 'Mimar harita sayfasını anlattı, balonya da var.'], at: 9 },
    { id: 'muneccim', name: 'paperboat|Scene tools', said: ['Simülatörde örnek proje açık bekliyor, ayarlar ekranı da hazır.'], at: 8 },
    { id: 'defterdar', name: 'Balonya Website', said: ['Ana sayfanın açılması yavaştı.'], at: 7 },
    { id: 'cellat', name: 'Balonya Website', said: ['Localhost sunucusu durdu.'], at: 5 },
    { id: 'katip', name: 'Map App|First test', said: ["Deneme sürümü hazır; uygulama henüz TestFlight'ta ya da App Store'da değil."], at: 6 },
  ]
  const c = (s) => concerned(s, people)
  assert.equal(c('Harita uygulaması ne oldu?'), 'katip')
  assert.equal(c('Balonya sitesi ne durumda?'), 'defterdar')
  assert.equal(c('Paper Boat bitti mi?'), 'muneccim')
  assert.equal(c('Simülatörde ne açık?'), 'muneccim')
  assert.equal(c('Sarayın mikrofonu çalışıyor mu?'), 'mimar')
  assert.equal(c("App Store'da mıyız?"), 'katip')
  assert.equal(c('Hava nasıl?'), null)
  assert.equal(c('Şunu düzelt'), null)
  assert.ok(isQuestion('harita ne oldu') && isQuestion('Bitti mi?') && !isQuestion('Ne varsa sil') && !isQuestion('Testleri koş'))
  assert.ok(asksState('Harita uygulaması ne oldu?') && !asksState("App Store'da mıyız?"))
  assert.match(alreadySaid("Uygulama App Store'da mı?", people[4].said), /TestFlight/)
  assert.equal(alreadySaid('Kaç para kazandık?', people[4].said), null)
})

test('nothing leaves without a clear yes', () => {
  for (const s of ['Evet.', 'hadi gönder', 'Tamam, başlat', 'Olur olur', 'yes go ahead']) assert.ok(agreed(s), s)
  for (const s of ['', 'Ooo! Oha. Bak bak.', 'Hayır', 'gönderme', 'Dur bekle', 'Tamam mı?', "Don't send it", 'Evet değil']) assert.ok(!agreed(s), s)
})

test('the same in English', () => {
  const o = (s) => { const h = understand(s, 'en'); return h.kind === 'order' ? [h.to, h.text] : h.to ? `${h.kind}:${h.to}` : h.kind }
  assert.deepEqual(o('Architect Sinan, fix the button.'), ['mimar', 'Fix the button.'])
  assert.deepEqual(o('Tell the Architect to fix the button'), ['mimar', 'Fix the button'])
  assert.deepEqual(o('Call the Scribe and have him write it down'), ['katip', 'Write it down'])
  assert.deepEqual(o('Hey Sinan, is the map done?'), ['mimar', 'Is the map done?'])
  assert.deepEqual(o('Ask the Treasurer how much we made'), ['defterdar', 'How much we made'])
  for (const s of ['Fix the report page', 'Write a status report', 'Let the button be red', 'Send the newsletter today']) assert.deepEqual(o(s), [null, s])
  for (const s of ['Call the Architect', 'Architect, come here', 'Bring me the Architect']) assert.equal(o(s), 'summon:mimar', s)
  for (const s of ['What did you do today?', 'So, what have you all been doing?', 'How are things going?', "What's new?", 'Any news?', 'Give me a report', 'Is it done?']) assert.equal(o(s), 'report', s)
  assert.equal(o('How is it going, Architect?'), 'report:mimar')
  for (const [s, k] of [['Who is working?', 'realm'], ['How much gold do I have?', 'gold'], ['Show me the treasury', 'gold'], ['Good evening everyone', 'greet'], ['Well done!', 'praise'], ['Enough', 'hush'], ['Call the council', 'divan'], ['Leave us', 'disperse'], ['Everyone, come back', 'gather'], ['You may go', 'dismiss'], ['Who is waiting?', 'petitions']]) assert.equal(o(s), k, s)
  for (const s of ['So be it.', 'Go ahead', 'Of course', 'I approve', 'Sure, send it']) assert.equal(verdict(s), 'yes', s)
  for (const s of ["Don't send it", 'Never mind', 'Forget it', 'Do not do it']) assert.equal(verdict(s), 'no', s)
  for (const s of ['Yes but run the tests first', 'No, make it blue', 'Start the server']) assert.equal(verdict(s), null, s)
  assert.ok(agreed('go ahead and send it') && !agreed('do not send it') && !agreed('never mind'))
  assert.ok(isQuestion('What is the price') && !isQuestion('Run the tests') && asksState('How is the map app going?') && !asksState('What is the price?'))
  const a = (seat, workspace, status = 'idle') => ({ seat, workspace, title: workspace, agent: 'Claude', status, away: false })
  const all = [a('mimar', 'palace', 'working'), a('muneccim', 'new-build', 'done'), a(null, 'micro')]
  const c = (s) => { const r = sentenceOf(s, all); return r && [r.act, ...r.on.map((x) => x.workspace)] }
  assert.deepEqual(c("Off with the Architect's head!"), ['head', 'palace'])
  assert.deepEqual(c('Executioner, get rid of the new build'), ['remove', 'new-build'])
  assert.deepEqual(c('Send micro away'), ['remove', 'micro'])
  assert.deepEqual(c('Remove everyone at rest'), ['remove', 'micro'])
  for (const s of ['Stop the music', 'Remove the button', 'Executioner, run the tests']) assert.equal(c(s), null, s)
})
