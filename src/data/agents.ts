import type { AgentDef } from '../types'
import { t } from '../lang'
import { CELLAT_HOME } from './chamber'

// The court: five before the throne and the Cellat in his chamber. The Sultan sits at (0, 0) looking
// toward +z; from the seat, "right" is -x. Models come from /models/<id>.glb, built by tools/characters
// at true height (scale 1: a turban must not count toward the automatic 1.78 m).
// Their names are read anew each time, so they follow the language of the palace.

export const AGENTS: AgentDef[] = [
  {
    id: 'sadrazam',
    get title() {
      return t('Sadrazam', 'Grand Vizier')
    },
    get to() {
      return t('Sadrazam’a', 'the Grand Vizier')
    },
    get role() {
      return t('Bütün işlerin başı', 'Chief of Staff & Product')
    },
    get duty() {
      return t('Sarayı yönetir, sırada ne olduğuna karar verir, işi dağıtır.', 'Runs the court, decides what gets built next and hands out the work.')
    },
    spot: [-2.5, 2.8],
    pose: 'stand',
    council: true,
    eye: 1.74,
    colors: { robe: '#efe7d3', inner: '#21563f' },
    voice: { pitch: 0.6, rate: 0.88 },
    model: { scale: 1 },
  },
  {
    id: 'katip',
    get title() {
      return t('Kâtip', 'Scribe')
    },
    get to() {
      return t('Kâtip’e', 'the Scribe')
    },
    get role() {
      return t('Özel kalem', 'Executive Assistant')
    },
    get duty() {
      return t('Tahtın yanında tabletiyle durur: hatırlatmalar, cevaplar, yeni fikirler.', 'Stands by the throne with his tablet: reminders, replies and fresh ideas.')
    },
    spot: [1.95, 1.5],
    pose: 'stand',
    eye: 1.56,
    colors: { robe: '#2b4c8c', inner: '#efe6d2' },
    voice: { pitch: 1.12, rate: 1.05 },
    model: { scale: 1, clips: { work: 'work' } },
  },
  {
    id: 'mimar',
    get title() {
      return t('Mimar Sinan', 'Architect Sinan')
    },
    get to() {
      return t('Mimar Sinan’a', 'Architect Sinan')
    },
    get role() {
      return t('Yazılım ve ajan mimarı', 'CTO & Bot Architect')
    },
    get duty() {
      return t('Makine dairesini ve her yeni ajanı o kurar: yapı, süreklilik, sürümler.', 'Builds the engine room and every new agent: architecture, uptime, releases.')
    },
    spot: [-2.9, 5.4],
    pose: 'stand',
    council: true,
    eye: 1.79,
    colors: { robe: '#7a5a33', inner: '#e8dcc0' },
    voice: { pitch: 0.7, rate: 0.92 },
    model: { scale: 1 },
  },
  {
    id: 'defterdar',
    get title() {
      return t('Defterdar', 'Treasurer')
    },
    get to() {
      return t('Defterdar’a', 'the Treasurer')
    },
    get role() {
      return t('Gelir ve büyüme', 'Growth & Revenue Analyst')
    },
    get duty() {
      return t('Her akçeyi sayar: gelir, büyüme, önemli rakamlar.', 'Counts every coin: revenue, growth, key numbers.')
    },
    spot: [2.7, 4.5],
    pose: 'stand',
    council: true,
    eye: 1.58,
    colors: { robe: '#4b2c5e', inner: '#e9d9a8' },
    voice: { pitch: 0.82, rate: 0.96 },
    model: { scale: 1 },
  },
  {
    id: 'muneccim',
    get title() {
      return t('Müneccimbaşı', 'Astrologer')
    },
    get to() {
      return t('Müneccimbaşı’na', 'the Astrologer')
    },
    get role() {
      return t('Araştırma ve tanıtım', 'Research, Social & Marketing')
    },
    get duty() {
      return t('Yıldızları da akışları da okur; eğilimleri sezer, kalabalıkları getirir.', 'Reads the stars and the feeds; predicts trends and brings the crowds.')
    },
    spot: [2.4, 7.0],
    pose: 'stand',
    council: true,
    eye: 1.5,
    colors: { robe: '#1d2a55', inner: '#c9b98a' },
    voice: { pitch: 0.9, rate: 0.78 },
    model: { scale: 1 },
  },
  {
    id: 'cellat',
    get title() {
      return t('Cellat', 'Executioner')
    },
    get to() {
      return t('Cellat’a', 'the Executioner')
    },
    get role() {
      return t('Hata avcısı', 'QA Lead')
    },
    get duty() {
      return t('Hataları infaz eder, kötü fikirleri öldürür, biten işleri kaldırır. Aşağıdaki odasında yaşar.', 'Executes bugs, kills bad ideas, retires dead tasks. Lives in his chamber below.')
    },
    spot: CELLAT_HOME,
    pose: 'stand',
    eye: 1.86,
    colors: { robe: '#7d1717', inner: '#2a1414' },
    voice: { pitch: 0.45, rate: 0.8 },
    model: { scale: 1 },
  },
]

export const AGENT_BY_ID: Record<string, AgentDef> = Object.fromEntries(AGENTS.map((a) => [a.id, a]))
