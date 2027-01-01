// A GitHub page as an empire: its projects fill the palace. The visitor's own browser reads what is public there;
// nothing is sent to us and nothing is changed on GitHub.

export interface Repo {
  name: string
  about: string
  language: string | null
  stars: number
  /** when it was last pushed to, ms */
  touched: number
  archived: boolean
}
/** an open issue */
export interface Trouble {
  id: string
  repo: string
  title: string
  by: string
  at: number
  url: string
}
export interface Realm {
  login: string
  /** a company or a club, not one person */
  many: boolean
  /** the year they came to GitHub */
  since: number
  followers: number
  /** their own, the last touched first */
  repos: Repo[]
  troubles: Trouble[]
  /** open issues in all */
  open: number
  /** commits that carry the name (of a company: those in its three brightest projects); null: GitHub did not say */
  commits: number | null
}

/** "torvalds", "@torvalds" or the address of the page */
export function readName(text: string): string | null {
  const s = text
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
  return /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(s) ? s : null
}

/** What went wrong, as the message of the error: nobody of that name, no project of their own, or GitHub lets nobody in for a while. */
export type Why = 'none' | 'empty' | 'busy'

async function call(path: string) {
  const r = await fetch(`https://api.github.com${path}`).catch(() => null)
  if (r?.ok) return r
  throw new Error((r?.status === 404 ? 'none' : 'busy') satisfies Why)
}
const ask = <T>(path: string) => call(path).then((r) => r.json() as Promise<T>)

interface RawRepo {
  name: string
  description: string | null
  language: string | null
  stargazers_count: number
  pushed_at: string | null
  created_at: string
  archived: boolean
  fork: boolean
}
interface RawIssue {
  id: number
  title: string
  html_url: string
  created_at: string
  repository_url: string
  user: { login: string; type?: string } | null
}
/** a title without what only machines read */
const words = (title: string) => title.replace(/<!--.*?(?:-->|$)/gs, ' ').replace(/`/g, '').replace(/\s+/g, ' ').trim()

const PAGE = 100
const PAGES = 3
const q = encodeURIComponent

const byName = (login: string) => ask<{ total_count: number }>(`/search/commits?q=${q(`author:${login}`)}&per_page=1`).then((r) => r.total_count)
/** with one commit to a page there are as many pages as commits */
const inProject = (login: string, name: string) => call(`/repos/${login}/${name}/commits?per_page=1`).then((r) => Number(r.headers.get('link')?.match(/[?&]page=(\d+)>; rel="last"/)?.[1] ?? 1))

export function countCommits({ login, many, repos }: Pick<Realm, 'login' | 'many' | 'repos'>): Promise<number | null> {
  const brightest = [...repos].sort((a, b) => b.stars - a.stars).slice(0, 3)
  return (many ? Promise.all(brightest.map((r) => inProject(login, r.name))).then((l) => l.reduce((a, b) => a + b)) : byName(login)).catch(() => null)
}

async function read(login: string): Promise<Realm> {
  const list = (page: number) => ask<RawRepo[]>(`/users/${login}/repos?type=owner&sort=pushed&per_page=${PAGE}&page=${page}`)
  const [me, first, issues] = await Promise.all([
    ask<{ login: string; type?: string; created_at: string; followers: number; public_repos: number }>(`/users/${login}`),
    list(1),
    ask<{ total_count: number; items: RawIssue[] }>(`/search/issues?q=${q(`user:${login} is:issue is:open archived:false`)}&sort=created&order=desc&per_page=10`).catch(() => ({ total_count: 0, items: [] })),
  ])
  const more = Math.min(PAGES, Math.ceil(me.public_repos / PAGE)) - 1
  const rest = await Promise.all(Array.from({ length: Math.max(0, more) }, (_, i) => list(i + 2).catch(() => [])))
  // one may turn up on two pages when somebody works meanwhile
  const own = [...new Map([first, ...rest].flat().map((r) => [r.name, r])).values()].filter((r) => !r.fork)
  // the page about themselves is no work of theirs, unless there is nothing else
  const works = own.filter((r) => r.name.toLowerCase() !== me.login.toLowerCase() && r.name !== '.github')
  const repos = (works.length ? works : own)
    .map((r) => ({ name: r.name, about: r.description?.trim() ?? '', language: r.language, stars: r.stargazers_count, touched: Date.parse(r.pushed_at ?? r.created_at), archived: r.archived }))
    .sort((a, b) => b.touched - a.touched)
  if (!repos.length) throw new Error('empty' satisfies Why)
  const who = { login: me.login, many: me.type === 'Organization', repos }
  return {
    ...who,
    since: new Date(me.created_at).getFullYear(),
    followers: me.followers,
    // a petition comes from a person
    troubles: issues.items.filter((i) => i.user?.type !== 'Bot' && words(i.title)).map((i) => ({ id: `t${i.id}`, repo: i.repository_url.split('/').at(-1)!, title: words(i.title), by: i.user?.login ?? '', at: Date.parse(i.created_at), url: i.html_url })),
    open: issues.total_count,
    commits: await countCommits(who),
  }
}

const HOUR = 3_600_000
const met = new Map<string, Promise<Realm>>()
/** Asked of GitHub once; a page loaded again within the hour still knows it, since GitHub answers only so many questions. */
export function visit(login: string): Promise<Realm> {
  const key = login.toLowerCase()
  let p = met.get(key)
  if (!p) {
    p = kept(key) ?? read(login).then((realm) => keep(key, realm))
    met.set(key, p)
    p.catch(() => met.delete(key))
  }
  return p
}
const shelf = (key: string) => `saray.realm.${key}`
function kept(key: string) {
  try {
    const k = JSON.parse(sessionStorage.getItem(shelf(key)) ?? 'null') as { at: number; realm: Realm } | null
    return k && Date.now() - k.at < HOUR ? Promise.resolve(k.realm) : null
  } catch {
    return null
  }
}
function keep(key: string, realm: Realm) {
  try {
    sessionStorage.setItem(shelf(key), JSON.stringify({ at: Date.now(), realm }))
  } catch {
    /* private mode */
  }
  return realm
}

const DAY = 24 * HOUR
export const daysOf = (r: Repo, now = Date.now()) => Math.max(0, Math.floor((now - r.touched) / DAY))

/** The empire at a glance. `gone`: whose head is off. */
export function survey(realm: Realm, gone: ReadonlySet<string> = new Set(), now = Date.now()) {
  const works = realm.repos.filter((r) => !gone.has(r.name))
  // what is archived has been laid to rest already
  const oldest = works.filter((r) => !r.archived).reverse()
  const tongues = new Map<string, number>()
  for (const { language: l } of works) if (l) tongues.set(l, (tongues.get(l) ?? 0) + 1)
  return {
    works,
    oldest,
    alive: works.filter((r) => daysOf(r, now) < 90),
    asleep: oldest.filter((r) => daysOf(r, now) > 365),
    silent: works.filter((r) => !r.about),
    stars: works.reduce((n, r) => n + r.stars, 0),
    bright: [...works].sort((a, b) => b.stars - a.stars).filter((r) => r.stars),
    language: [...tongues].sort((a, b) => b[1] - a[1])[0] ?? null,
  }
}
