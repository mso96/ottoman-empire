import type { AgentSnapshot, Idea, Report, Status } from '../types'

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
      'Needs your nod on 2 items',
      {
        title: 'State of the court',
        updatedAt: ago(8),
        summary: 'Four of six are busy. Two decisions wait for you.',
        bullets: [
          'Approve the spring pricing test (Defterdar and the Müneccimbaşı agree).',
          'Pick the launch city for the next marketing push: Istanbul or Berlin.',
          'Cellat retired 6 stale tasks; the backlog is 18% lighter.',
          'Mimar Sinan shipped build 1.8; live since this morning.',
        ],
        metrics: [
          { label: 'Tasks open', value: '41', delta: '-9', up: true },
          { label: 'Waiting on you', value: '2' },
          { label: 'Done today', value: '17', delta: '+5', up: true },
        ],
      },
      'Hünkârım, the court is in order. Two matters need your word before the council.',
    ),
    snap(
      'katip',
      'working',
      'Drafting your day',
      {
        title: 'Your day',
        updatedAt: ago(3),
        summary: '3 meetings, 1 deadline, 2 replies owed.',
        bullets: [
          '14:00 investor call (notes ready in your scroll).',
          'Reply to the design agency about the brand refresh.',
          'Tax filing due Friday; Defterdar has the numbers.',
          'Your mother’s birthday is in 4 days.',
        ],
      },
      'Hünkârım, I have three reminders and one idea for you.',
    ),
    snap(
      'defterdar',
      'working',
      'Closing December books',
      {
        title: 'Treasury',
        updatedAt: ago(15),
        summary: 'December revenue is $18.4k, up 21% on November. Runway: 19 months.',
        bullets: [
          'Annual plans are 58% of new subscriptions.',
          'Refunds 1.9% (healthy).',
          'Turkey and Germany grew fastest after localization.',
        ],
        metrics: [
          { label: 'MRR', value: '$18.4k', delta: '+21%', up: true },
          { label: 'Paying users', value: '2,310', delta: '+312', up: true },
          { label: 'Churn', value: '3.1%', delta: '-0.4', up: true },
          { label: 'Runway', value: '19 mo' },
        ],
        series: { label: 'Revenue by month ($k)', values: [6.1, 7.4, 8.2, 9.9, 11.3, 12.0, 13.6, 15.2, 18.4], unit: 'k' },
      },
      'The coffers are fuller than last moon, Hünkârım. 18.4 thousand gold this month.',
    ),
    snap(
      'cellat',
      'working',
      'Sharpening the blade',
      {
        title: 'Executions',
        updatedAt: ago(25),
        summary: '23 bugs executed this week. 4 still at large, none critical.',
        bullets: [
          'Executed: export freezes on 4K clips (fixed in 1.8).',
          'Executed: 6 stale tasks nobody touched in 60 days.',
          'At large: flaky payment test, caption drift on iPad.',
        ],
        metrics: [
          { label: 'Executed (7d)', value: '23', delta: '+8', up: true },
          { label: 'At large', value: '4', delta: '-3', up: true },
          { label: 'Test pass', value: '98.7%' },
        ],
      },
      'Name the bug, my Sultan, and its head is yours.',
    ),
    snap(
      'mimar',
      'working',
      'Laying the stones of build 1.8',
      {
        title: 'Building works',
        updatedAt: ago(40),
        summary: 'Build 1.8 is ready: exports are twice as fast. The Observatory is next.',
        bullets: [
          'Uptime held at 99.98% all week.',
          'Drafting plans for a new room: the Observatory, for the Müneccimbaşı.',
          'Each agent now writes a daily report to the Sadrazam.',
        ],
        metrics: [
          { label: 'Agents', value: '6' },
          { label: 'Rooms', value: '4' },
        ],
      },
      'Every agent stands on a good foundation, Hünkârım. Tell me what to build.',
    ),
    snap(
      'muneccim',
      'done',
      'Weekly omens ready',
      {
        title: 'Omens & news from X',
        updatedAt: ago(10),
        summary: 'The stars favor short vertical tutorials this month. Two rivals launched AI editors.',
        bullets: [
          '“Silent vlog” edits are up 140% this week on X and TikTok.',
          'A rival raised prices 30%; their users are asking for alternatives.',
          'People keep asking how to remove filler words; our feature is barely known.',
        ],
        metrics: [
          { label: 'Mentions (7d)', value: '1,204', delta: '+33%', up: true },
          { label: 'Sentiment', value: '78% warm' },
        ],
      },
      'I have read the sky and the timeline, my Sultan. Both point the same way.',
    ),
  ]
}

export const IDEAS: Omit<Idea, 'id'>[] = [
  { text: 'Offer a yearly plan at 40% off for the first 500 people.', why: 'Annual plans are already 58% of new sales.', suggestedFor: 'defterdar' },
  { text: 'Turn the filler-word demo into a 9-second reel.', why: 'The Müneccimbaşı sees people asking for it on X.', suggestedFor: 'muneccim' },
  { text: 'Add Arabic before Ramadan.', why: 'Usage in the Gulf doubles during Ramadan evenings.', suggestedFor: 'mimar' },
  { text: 'Hold office hours for creators every Thursday.', why: 'Creators who talk to us post 3x more.', suggestedFor: 'muneccim' },
  { text: 'Build an agent that answers App Store reviews.', why: '61 reviews are unanswered.', suggestedFor: 'mimar' },
  { text: 'Kill the desktop version.', why: '2% of usage, 20% of the bug reports.', suggestedFor: 'cellat' },
  { text: 'Write a weekly letter to users in your own voice.', why: 'Founder letters get twice the opens.', suggestedFor: 'sadrazam' },
  { text: 'Send an email to people who abandoned onboarding at step 3.', why: 'Most of them leave at the same step.', suggestedFor: 'sadrazam' },
  { text: 'Book the dentist; it has been 11 months.', why: 'You asked me to remind you.', suggestedFor: 'katip' },
]

export const NOTICES: { agentId: string; title: string; body: string }[] = [
  { agentId: 'defterdar', title: 'A new record day', body: '$1,140 came in today, the best day ever.' },
  { agentId: 'mimar', title: 'Build 1.8 is live', body: 'Rolled out to 100%. No crashes so far.' },
  { agentId: 'muneccim', title: 'Omen from X', body: 'A creator with 900k followers just praised the app.' },
  { agentId: 'cellat', title: 'Bug executed', body: 'The caption drift on iPad is dead.' },
  { agentId: 'muneccim', title: 'Reel ready', body: '“Before and after in 9 seconds” is ready for your eye.' },
  { agentId: 'muneccim', title: 'Campaign milestone', body: '10,000 installs this week.' },
]

/** Mock posts on X that mention the product; the court reacts to them. */
export const MENTIONS: { author: string; text: string }[] = [
  { author: '@editsbymira', text: 'this app removed every "um" from my podcast in 4 seconds. witchcraft' },
  { author: '@grumpydev', text: 'export crashed twice on my iPad. not great.' },
  { author: '@creatorweekly', text: 'Top 5 editing apps of the year, #2 will surprise you' },
  { author: '@lina_films', text: 'I would pay double for this. do not tell them.' },
]

export const DIVAN_LINES: Record<string, string[]> = {
  sadrazam: ['The court is in order. Two matters need your word.', 'We closed 17 tasks since dawn.'],
  mimar: ['Build 1.8 ships tonight; exports are twice as fast.', 'Uptime held at 99.98% all week.'],
  defterdar: ['Revenue is up 21% this month: $18.4 thousand.', 'Runway is 19 months.'],
  muneccim: ['Short tutorials are rising; a rival raised prices.', 'Mentions are up a third this week.'],
}

export const DIVAN_DECISIONS = [
  'Ship build 1.8 tonight.',
  'Start the templates gallery next sprint.',
  'Test the yearly plan discount for two weeks.',
]

const REPLIES: Record<string, string[]> = {
  default: ['As you command, Hünkârım.', 'It will be done before the evening call to prayer.', 'I will report back to the Sadrazam.'],
  cellat: ['Its head will roll by nightfall.', 'Consider it executed.'],
  defterdar: ['I will count it twice and tell you the number.', 'The ledger will show it by tomorrow.'],
  katip: ['Written down, my Sultan. I will remind you.', 'Noted in your scroll.'],
  muneccim: ['I will consult the stars and the timeline.', 'The omens will be in by dusk.'],
}

export function mockReply(agentId: string, text: string): string {
  const pool = REPLIES[agentId] ?? REPLIES.default
  const line = pool[Math.floor(Math.random() * pool.length)]
  const short = text.length > 60 ? text.slice(0, 57) + '…' : text
  return `${line} (“${short}”)`
}
