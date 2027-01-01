import test from 'node:test'
import assert from 'node:assert/strict'
import { readName, survey, visit } from './realm.ts'

test('a name is read however it is written', () => {
  for (const s of ['octo-cat', ' @octo-cat ', 'github.com/octo-cat', 'https://github.com/octo-cat/spoon?tab=x', 'HTTPS://www.github.com/octo-cat#a']) assert.equal(readName(s), 'octo-cat', s)
  for (const s of ['', ' ', 'two words', '-a', 'a-', 'a--b', 'index.html', 'ş', 'a'.repeat(40), 'https://example.com/me']) assert.equal(readName(s), null, s)
})

const NOW = Date.now()
const ago = (days) => new Date(NOW - days * 86_400_000).toISOString()
const repo = (name, days, o = {}) => ({ name, description: null, language: 'Go', stargazers_count: 0, pushed_at: ago(days), created_at: ago(days + 9), archived: false, fork: false, ...o })

/** GitHub, answering from a table; what is asked for is written down. */
function github(t, answers) {
  const asked = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    const path = url.replace('https://api.github.com', '')
    asked.push(path)
    const key = Object.keys(answers).find((k) => path.startsWith(k))
    const a = key ? answers[key] : 404
    return typeof a === 'number' ? { ok: false, status: a } : { ok: true, status: 200, headers: new Headers(a.link ? { link: a.link } : {}), json: async () => (typeof a === 'function' ? a(path) : a) }
  })
  return asked
}
const me = (login, o = {}) => ({ login, created_at: '2014-05-01T00:00:00Z', followers: 7, public_repos: 6, ...o })

test('a page becomes an empire', async (t) => {
  const asked = github(t, {
    '/users/Ada/repos': [repo('ada', 1), repo('bridge', 3, { description: ' Spans ', stargazers_count: 4 }), repo('copy', 1, { fork: true }), repo('tower', 800, { stargazers_count: 9, language: 'C' }), repo('vault', 900, { archived: true }), repo('shell', 0, { pushed_at: null, created_at: ago(500) })],
    '/users/Ada': me('Ada'),
    '/search/issues': { total_count: 12, items: [{ id: 7, title: 'Dependency Dashboard', repository_url: '', user: { login: 'renovate[bot]', type: 'Bot' } }, { id: 6, title: '<!-- made by a machine:v1 -->', repository_url: '', user: { login: 'bob' } }, { id: 5, title: '<!-- x -->`It`  leaks', html_url: 'https://github.com/Ada/tower/issues/1', created_at: ago(20), repository_url: 'https://api.github.com/repos/Ada/tower', user: { login: 'bob' } }] },
    '/search/commits': { total_count: 321 },
  })
  const r = await visit('Ada')
  assert.deepEqual([r.login, r.since, r.followers, r.open, r.commits], ['Ada', 2014, 7, 12, 321])
  assert.deepEqual(r.repos.map((x) => x.name), ['bridge', 'shell', 'tower', 'vault'])
  // neither a machine nor an empty title comes with a petition
  assert.deepEqual([r.troubles.length, r.troubles[0].repo, r.troubles[0].title, r.troubles[0].by, r.repos[0].about], [1, 'tower', 'It leaks', 'bob', 'Spans'])
  const names = (l) => l.map((x) => x.name)
  const f = survey(r)
  assert.deepEqual([names(f.alive), names(f.asleep), names(f.oldest), names(f.bright), f.stars, f.language], [['bridge'], ['tower', 'shell'], ['tower', 'shell', 'bridge'], ['tower', 'bridge'], 13, ['Go', 3]])
  // a head that is off is counted nowhere
  assert.deepEqual([names(survey(r, new Set(['tower'])).asleep), survey(r, new Set(['tower'])).stars], [['shell'], 4])
  // the second time nobody is asked
  const n = asked.length
  assert.equal(await visit('ada'), r)
  assert.equal(asked.length, n)
})

test('many projects are read page by page, three at most', async (t) => {
  const asked = github(t, {
    '/users/Many/repos': (path) => [repo(`p${new URL(`http://x${path}`).searchParams.get('page')}`, 1)],
    '/users/Many': me('Many', { public_repos: 950 }),
    '/search/': 403,
  })
  const r = await visit('Many')
  assert.deepEqual(r.repos.map((x) => x.name).sort(), ['p1', 'p2', 'p3'])
  assert.deepEqual([r.commits, r.open, r.troubles], [null, 0, []])
  assert.equal(asked.filter((p) => p.includes('/repos')).length, 3)
})

test('of a company the commits are counted in its brightest projects', async (t) => {
  const pages = (n) => ({ link: `<https://api.github.com/repositories/1/commits?per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/commits?per_page=1&page=${n}>; rel="last"` })
  const asked = github(t, {
    '/users/Guild/repos': [repo('a', 1, { stargazers_count: 5 }), repo('b', 2, { stargazers_count: 9 }), repo('c', 3), repo('d', 4, { stargazers_count: 7 }), repo('a', 1, { stargazers_count: 5 })],
    '/users/Guild': me('Guild', { type: 'Organization' }),
    '/repos/Guild/a/': pages(40),
    '/repos/Guild/b/': pages(300),
    '/repos/Guild/d/': {},
    '/search/issues': { total_count: 0, items: [] },
  })
  const r = await visit('Guild')
  assert.deepEqual([r.many, r.commits, r.repos.length], [true, 341, 4])
  assert.equal(asked.filter((p) => p.startsWith('/search/commits')).length, 0)
})

test('why there is no empire', async (t) => {
  github(t, { '/users/Bare/repos': [repo('copy', 1, { fork: true })], '/users/Bare': me('Bare'), '/users/Late': 403, '/search/': { total_count: 0, items: [] } })
  await assert.rejects(visit('Nobody'), { message: 'none' })
  await assert.rejects(visit('Bare'), { message: 'empty' })
  await assert.rejects(visit('Late'), { message: 'busy' })
  // asked again, GitHub gets another chance
  await assert.rejects(visit('Late'), { message: 'busy' })
})
