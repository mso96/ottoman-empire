import type { CourtBridge } from './types'
import type { AgentSnapshot, CourtEvent, DivanSummary, Idea, Petition, Report, Subject, Word } from '../types'
import { lang, listed, locale, t } from '../lang'
import { asksState, isQuestion, lower } from '../orders'
import { REALM_SAY } from '../phrases'
import { countCommits, daysOf, survey, type Realm, type Repo } from '../realm'
import { mockReply, uid } from './mockData'

// The court of a GitHub page. Each courtier reports on its projects; the orders are a game, nothing is changed on GitHub.

const num = (n: number) => n.toLocaleString(locale())
/** "1 star", "2 stars" */
const many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`

/** 12 days, 7 months, 4 years */
function span(days: number): [number, string, string] {
  const whole = (n: number) => Math.max(1, Math.floor(n))
  return days < 30 ? [days, 'gün', 'day'] : days < 365 ? [whole(days / 30.4), 'ay', 'month'] : [whole(days / 365.25), 'yıl', 'year']
}
const when = (r: Repo) => lately(daysOf(r))
function lately(days: number) {
  if (days < 2) return days ? t('dün', 'yesterday') : t('bugün', 'today')
  const [n, tr, en] = span(days)
  return t(`${n} ${tr} önce`, `${many(n, en)} ago`)
}
const DIR: Record<string, string> = { gün: 'gündür', ay: 'aydır', yıl: 'yıldır' }
export function untouched(r: Repo) {
  const days = daysOf(r)
  if (days < 2) return t(`${when(r)} üzerinde çalışılmış`, `worked on ${when(r)}`)
  const [n, tr, en] = span(days)
  return t(`${n} ${DIR[tr]} el değmemiş`, `untouched for ${many(n, en)}`)
}

/** the first few by name, the rest by number */
function some(l: Repo[], most = 3) {
  const names = l.slice(0, most).map((r) => r.name)
  const more = l.length - names.length
  return listed(more ? [...names, t(`${num(more)} proje daha`, `${num(more)} more`)] : names)
}

const COUNCIL = ['sadrazam', 'mimar', 'defterdar', 'muneccim']

export class GitHubCourt implements CourtBridge {
  readonly name = 'GitHub'
  private gone = new Set<string>()
  private answered = new Set<string>()
  private thoughts = 0
  constructor(readonly realm: Realm) {}

  private see = () => survey(this.realm, this.gone)

  async listAgents(): Promise<AgentSnapshot[]> {
    const { since, followers, commits, open, many: company } = this.realm
    const { works, oldest, alive, asleep, silent, stars, bright, language } = this.see()
    const last = works[0]
    const n = works.length
    const is = (id: string, carries: string, word: Word, report: Omit<Report, 'updatedAt' | 'bullets'> & { bullets?: (string | false)[] }, status: AgentSnapshot['status'] = 'working'): AgentSnapshot => ({
      id,
      status,
      note: carries,
      carries,
      word,
      report: { ...report, updatedAt: new Date().toISOString(), bullets: (report.bullets ?? []).filter((b): b is string => !!b) },
      chat: [],
    })
    return [
      is(
        'sadrazam',
        t(`${num(n)} proje`, many(n, 'project')),
        { text: REALM_SAY.realm(), fact: t(`${num(n)} proje · ${num(alive.length)} canlı · ${num(asleep.length)} uykuda`, `${many(n, 'project')} · ${num(alive.length)} alive · ${num(asleep.length)} asleep`) },
        {
          title: t('Mülkünüz', 'Your realm'),
          summary: [
            t(`${num(n)} projeniz var.`, `You hold ${many(n, 'project')}.`),
            alive.length && t(`${num(alive.length)} tanesine son üç ayda el sürüldü.`, `${num(alive.length)} worked on in the last three months.`),
            asleep.length && t(`${num(asleep.length)} tanesi bir yıldır uykuda.`, `${num(asleep.length)} asleep for over a year.`),
          ]
            .filter(Boolean)
            .join(' '),
          metrics: [
            { label: t('Proje', 'Projects'), value: num(n) },
            { label: t('Canlı', 'Alive'), value: num(alive.length) },
            { label: t('Uykuda', 'Asleep'), value: num(asleep.length) },
          ],
          bullets: [
            t(`${since} yılından beri tahttasınız.`, `On the throne since ${since}.`),
            !!language && t(`En çok ${language[0]} yazılmış: ${num(language[1])} proje.`, `Mostly written in ${language[0]}: ${many(language[1], 'project')}.`),
            !!followers && t(`${num(followers)} kişi sizi izliyor.`, `${many(followers, 'follower')}.`),
          ],
        },
      ),
      is(
        'katip',
        silent.length ? t(`${num(silent.length)} proje sözsüz`, `${num(silent.length)} without a word`) : t('Defterler tamam', 'The books are complete'),
        silent.length ? { text: REALM_SAY.gaps(), fact: some(silent) } : { text: REALM_SAY.clean() },
        {
          title: t('Defterler', 'The books'),
          summary: silent.length ? t(`${num(silent.length)} projenizin açıklaması boş.`, `${many(silent.length, 'project')} without a description.`) : t('Her projenizin açıklaması yazılı.', 'Every project of yours has a description.'),
          metrics: [
            { label: t('Açıklamasız', 'No description'), value: num(silent.length) },
            { label: t('Açık sorun', 'Open issues'), value: num(open) },
          ],
          bullets: silent.slice(0, 6).map((r) => r.name),
        },
      ),
      is(
        'defterdar',
        commits === null ? t('Altın sayıyor', 'Counting gold') : t(`${num(commits)} altın`, `${num(commits)} gold`),
        { text: REALM_SAY.treasury(), fact: commits === null ? undefined : t(`${num(commits)} commit, ${num(commits)} altın`, `${many(commits, 'commit')}, ${num(commits)} gold`) },
        {
          title: t('Hazine', 'Treasury'),
          summary:
            commits === null
              ? t('Hazine hâlâ sayılıyor. Birazdan yine sorun.', 'The treasury is still being counted. Ask again in a moment.')
              : company
                ? t(`En parlak projelerinizde ${num(commits)} commit var. Her biri bir altın.`, `There are ${many(commits, 'commit')} in your brightest projects. Each is a piece of gold.`)
                : t(`GitHub’da adınızı taşıyan ${num(commits)} commit var. Her biri bir altın.`, `${many(commits, 'commit')} on GitHub ${commits === 1 ? 'carries' : 'carry'} your name. Each is a piece of gold.`),
        },
      ),
      is(
        'mimar',
        last?.name ?? t('Şantiye boş', 'No building site'),
        { text: REALM_SAY.site(), fact: last && `${last.name} · ${when(last)}` },
        {
          title: t('Şantiye', 'The building site'),
          summary: last ? t(`En son ${last.name} üzerinde çalışıldı, ${when(last)}.`, `${last.name} was worked on last, ${when(last)}.`) : t('Ayakta yapı kalmadı.', 'No building is left standing.'),
          metrics: [
            { label: t('Son üç ay', 'Last three months'), value: num(alive.length) },
            ...(language ? [{ label: t('En çok', 'Mostly'), value: language[0] }] : []),
          ],
          bullets: [!!last?.about && last.about, ...works.slice(1, 5).map((r) => `${r.name}: ${when(r)}`)],
        },
        alive.length ? 'working' : 'idle',
      ),
      is(
        'muneccim',
        t(`${num(stars)} yıldız`, many(stars, 'star')),
        bright.length ? { text: REALM_SAY.stars(), fact: t(`${bright[0].name} · ${num(bright[0].stars)} yıldız`, `${bright[0].name} · ${many(bright[0].stars, 'star')}`) } : { text: REALM_SAY.dark() },
        {
          title: t('Yıldızlar', 'The stars'),
          summary: bright.length
            ? t(`Göğünüzde ${num(stars)} yıldız var. En parlağı ${bright[0].name}.`, `${many(stars, 'star')} in your sky. ${bright[0].name} is the brightest.`)
            : t('Henüz yıldız yok. İlki en zorudur.', 'No stars yet. The first is the hardest.'),
          metrics: [
            { label: t('Yıldız', 'Stars'), value: num(stars) },
            { label: t('İzleyen', 'Followers'), value: num(followers) },
          ],
          bullets: bright.slice(0, 5).map((r) => `${r.name}: ${num(r.stars)}`),
        },
        'done',
      ),
      is(
        'cellat',
        asleep.length ? t(`${num(asleep.length)} kelle bekliyor`, `${many(asleep.length, 'head')} waiting`) : t('Kütük boş', 'The block is empty'),
        asleep.length ? { text: REALM_SAY.block(), fact: `${asleep[0].name} · ${untouched(asleep[0])}` } : { text: REALM_SAY.alive() },
        {
          title: t('Kütük', 'The block'),
          summary: asleep.length
            ? t(`${num(asleep.length)} projeye bir yıldır el sürülmemiş. En eskisi ${asleep[0].name}.`, `${many(asleep.length, 'project')} untouched for over a year. ${asleep[0].name} is the oldest.`)
            : t('Bir yıldır el sürülmemiş proje yok.', 'No project has been left alone for a year.'),
          bullets: oldest.slice(0, 5).map((r) => `${r.name}: ${untouched(r)}`),
        },
        'idle',
      ),
    ]
  }

  /** A question is answered from the books: about the project it names, or about their own work. */
  async sendMessage(agentId: string, text: string) {
    await new Promise((r) => setTimeout(r, 900))
    const words = lower(text).split(/[^\p{L}\d_.-]+/u)
    const r = this.see().works.find((r) => r.name.length > 2 && words.includes(lower(r.name)))
    const own = r || asksState(text) || isQuestion(text) ? (await this.listAgents()).find((a) => a.id === agentId)?.report.summary : undefined
    return { id: uid(), from: 'agent' as const, text: r ? this.tell(r) : (own ?? mockReply(agentId)), at: new Date().toISOString() }
  }
  private tell(r: Repo) {
    const state = r.archived ? t('rafa kaldırılmış', 'laid to rest') : untouched(r)
    return [t(`${r.name}: ${state}, ${num(r.stars)} yıldız.`, `${r.name}: ${state}, ${many(r.stars, 'star')}.`), r.about].filter(Boolean).join(' ')
  }
  async issueFerman() {
    return { id: uid('ferman') }
  }

  async holdDivan(): Promise<DivanSummary> {
    const { works, asleep, silent, stars } = this.see()
    const all = await this.listAgents()
    const n = works.length
    return {
      id: uid('divan'),
      heldAt: new Date().toISOString(),
      speeches: COUNCIL.map((id) => all.find((a) => a.id === id)!).map((a) => ({ agentId: a.id, line: a.word!.text, fact: a.word!.fact })),
      decisions: [
        works[0] && t(`${works[0].name} bitsin.`, `${works[0].name} shall be finished.`),
        asleep[0] && t(`${asleep[0].name} Cellat’a gitsin.`, `${asleep[0].name} goes to the Executioner.`),
        silent[0] && t(`${silent[0].name} için bir satır yazılsın.`, `A line shall be written about ${silent[0].name}.`),
      ].filter(Boolean),
      summary: [t(`${num(n)} proje, ${num(stars)} yıldız.`, `${many(n, 'project')}, ${many(stars, 'star')}.`), asleep.length && t(`${num(asleep.length)} tanesi bir yıldır uykuda.`, `${num(asleep.length)} asleep for over a year.`)].filter(Boolean).join(' '),
    }
  }

  async nextIdea(): Promise<Idea | null> {
    const { asleep, silent, bright } = this.see()
    const loved = bright.find((r) => asleep.includes(r))
    const ideas: Omit<Idea, 'id'>[] = []
    if (loved) ideas.push({ text: t(`${loved.name} uykusundan uyansın.`, `Wake ${loved.name} from its sleep.`), why: t(`${span(daysOf(loved))[0]} ${DIR[span(daysOf(loved))[1]]} el değmemiş, yine de ${num(loved.stars)} yıldızı var.`, `It is ${untouched(loved)}, and still it has ${many(loved.stars, 'star')}.`), suggestedFor: 'mimar' })
    if (silent[0]) ideas.push({ text: t(`${silent[0].name} için bir satır yazalım.`, `Let us write a line about ${silent[0].name}.`), why: t('Kapısına gelen ne olduğunu anlamıyor.', 'Whoever comes to its door cannot tell what it is.'), suggestedFor: 'katip' })
    if (bright[0]) ideas.push({ text: t(`${bright[0].name} için yeni bir sürüm çıkaralım.`, `Let us bring out a new version of ${bright[0].name}.`), why: t('Göğünüzün en parlak yıldızı o.', 'It is the brightest star in your sky.'), suggestedFor: 'mimar' })
    return ideas.length ? { ...ideas[this.thoughts++ % ideas.length], id: uid('idea') } : null
  }
  async resolveIdea() {}

  /** always two to begin with: that is what the Sadrazam says at the door */
  async listPetitions(): Promise<Petition[]> {
    const { works, oldest, silent, bright } = this.see()
    const at = new Date().toISOString()
    const resting = bright.find((r) => !r.archived && daysOf(r) >= 30) ?? oldest.find((r) => daysOf(r) >= 30) ?? works[0]
    const trouble = this.realm.troubles.find((i) => !this.gone.has(i.repo))
    const all: (Petition | undefined)[] = [
      resting && { id: `go:${resting.name}`, agentId: 'mimar', from: resting.name, text: t(`${resting.name} işine devam edelim mi?`, `Shall we go on with ${resting.name}?`), context: [`${untouched(resting)[0].toLocaleUpperCase(lang())}${untouched(resting).slice(1)}.`, resting.about].filter(Boolean).join(' '), yesNo: true, at, word: { text: REALM_SAY.goOn(), fact: `${resting.name} · ${untouched(resting)}` } },
      trouble
        ? { id: trouble.id, agentId: 'katip', from: trouble.repo, text: t('Bu derde çare bulalım mı?', 'Shall we see to it?'), context: `“${trouble.title}” (${[trouble.by, lately(Math.floor((Date.now() - trouble.at) / 86_400_000))].filter(Boolean).join(', ')})`, yesNo: true, at, word: { text: REALM_SAY.trouble(), fact: `${trouble.repo} · ${trouble.title}` }, url: trouble.url }
        : silent[0]
          ? { id: `say:${silent[0].name}`, agentId: 'katip', from: silent[0].name, text: t(`${silent[0].name} için bir satır yazalım mı?`, `Shall we write a line about ${silent[0].name}?`), context: t('Açıklaması boş duruyor.', 'Its description is empty.'), yesNo: true, at, word: { text: REALM_SAY.nameless(), fact: silent[0].name } }
          : { id: 'new', agentId: 'sadrazam', from: t('yeni sefer', 'a new campaign'), text: t('Yeni bir projeye başlayalım mı?', 'Shall we start a new project?'), context: '', yesNo: true, at, word: { text: REALM_SAY.campaign() } },
    ]
    return all.filter((p): p is Petition => !!p && !this.answered.has(p.id))
  }
  async answerPetition(id: string) {
    this.answered.add(id)
  }

  async listSubjects(): Promise<Subject[]> {
    const { works, oldest } = survey(this.realm)
    return (oldest.length ? oldest : [...works].reverse())
      .slice(0, 30)
      .map((r) => ({ sessionId: r.name, name: r.name, agent: 'GitHub', workspace: r.name, title: r.about || r.name, seat: null, status: 'idle', away: this.gone.has(r.name), since: untouched(r) }))
  }
  async sentence(id: string, act: 'stop' | 'remove' | 'pardon') {
    if (act === 'pardon') this.gone.delete(id)
    else this.gone.add(id)
    return { told: false }
  }

  async countGold() {
    return { tokens: this.realm.commits ?? 0, today: 0 }
  }

  subscribe(onEvent: (e: CourtEvent) => void) {
    const { works, bright, asleep } = this.see()
    const tell: [string, string | false][] = [
      ['muneccim', !!bright[0] && t(`En parlak yıldız: ${bright[0].name}`, `Brightest star: ${bright[0].name}`)],
      ['mimar', !!works[0] && t(`Son taş: ${works[0].name}`, `Last stone laid: ${works[0].name}`)],
      ['cellat', !!asleep.length && t(`${num(asleep.length)} kelle bekliyor`, `${many(asleep.length, 'head')} waiting`)],
    ]
    const timers = tell.map(([agentId, title], i) => setTimeout(() => title && onEvent({ type: 'notice', agentId, title, body: title }), 16_000 + i * 45_000))
    // GitHub counts commits for so many people a minute; the next minute it is our turn
    if (this.realm.commits === null)
      timers.push(
        setTimeout(async () => {
          this.realm.commits = await countCommits(this.realm)
          const snapshot = (await this.listAgents()).find((a) => a.id === 'defterdar')
          if (snapshot) onEvent({ type: 'snapshot', agentId: snapshot.id, snapshot })
        }, 61_000),
      )
    return () => timers.forEach(clearTimeout)
  }
}
