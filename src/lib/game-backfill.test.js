import { beforeEach, describe, expect, it } from 'vitest'
import { backfillGameResults } from './game-migrations'
import { getGameResult } from './game-rules'
import { getGamesForTeam, getGroupStats } from './game-storage'

const GAMES_KEY = '500-scorer-games'
const BACKUP_KEY = '500-scorer-games-backup-before-result-backfill'
const MIGRATIONS_KEY = '500-scorer-migrations'

beforeEach(() => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  }
})

const round = (pts, extra = {}) => ({ callerIndex: 0, suit: 'Hearts', tricks: 7, bidValue: 200, callerTricksWon: 5, bidMade: false, pts, ...extra })

function game(overrides = {}) {
  return {
    id: 'g1',
    mode: 'team',
    twoHanded: false,
    teamKey: 'Blues::Reds',
    teams: ['Reds', 'Blues'],
    members: [['Alice', 'Bob'], ['Cara', 'Dan']],
    scores: [0, 0],
    rounds: [],
    currentRound: null,
    winner: null,
    startedAt: 1700000000000,
    winMode: 'points',
    firstDealerIndex: 0,
    ...overrides,
  }
}

const bustedGame = (overrides = {}) =>
  game({
    scores: [-640, 150],
    rounds: [round([-300, 50]), round([-220, 40]), round([-120, 60])],
    ...overrides,
  })

const read = () => JSON.parse(localStorage.getItem(GAMES_KEY))

describe('backfillGameResults', () => {
  it('credits an unfinished game that had passed -500 under the old rules, keeping rounds and scores untouched', () => {
    const original = bustedGame()
    localStorage.setItem(GAMES_KEY, JSON.stringify([original]))

    expect(backfillGameResults()).toBe(1)

    const [out] = read()
    expect(out.winner).toBe(1)
    expect(out.winners).toEqual([1])
    expect(out.losers).toEqual([0])
    expect(out.scores).toEqual(original.scores)
    expect(out.rounds).toEqual(original.rounds)
    expect(out.teams).toEqual(original.teams)
    expect(out.resultBackfilled).toBe(true)
  })

  it('does not change games that are already decided, still in progress, or not play-to-500', () => {
    const decided = game({ id: 'd', scores: [520, 10], rounds: [round([520, 10])], winner: 0 })
    const open = game({ id: 'o', scores: [-300, 100], rounds: [round([-300, 100])] })
    const hands = game({ id: 'h', winMode: 'hands', targetHands: 8, scores: [-700, 0], rounds: [round([-700, 0])] })
    const games = [decided, open, hands]
    localStorage.setItem(GAMES_KEY, JSON.stringify(games))
    const raw = localStorage.getItem(GAMES_KEY)

    expect(backfillGameResults()).toBe(0)
    expect(localStorage.getItem(GAMES_KEY)).toBe(raw)
  })

  it('uses the first moment a side crossed the line, not where the scores ended up', () => {
    const recovered = game({
      scores: [-100, 400],
      rounds: [round([-520, 100]), round([420, 300])],
    })
    localStorage.setItem(GAMES_KEY, JSON.stringify([recovered]))
    backfillGameResults()
    expect(read()[0].winner).toBe(1)
    expect(read()[0].losers).toEqual([0])
  })

  it('backs up the original data before writing and never overwrites that backup', () => {
    const original = JSON.stringify([bustedGame()])
    localStorage.setItem(GAMES_KEY, original)
    backfillGameResults()
    expect(localStorage.getItem(BACKUP_KEY)).toBe(original)

    localStorage.setItem(GAMES_KEY, JSON.stringify([bustedGame({ id: 'g2' })]))
    localStorage.removeItem(MIGRATIONS_KEY)
    backfillGameResults()
    expect(localStorage.getItem(BACKUP_KEY)).toBe(original)
  })

  it('is idempotent and only runs once', () => {
    localStorage.setItem(GAMES_KEY, JSON.stringify([bustedGame()]))
    expect(backfillGameResults()).toBe(1)
    const after = localStorage.getItem(GAMES_KEY)
    expect(backfillGameResults()).toBe(0)
    expect(localStorage.getItem(GAMES_KEY)).toBe(after)
  })

  it('leaves unreadable or unexpected data alone', () => {
    localStorage.setItem(GAMES_KEY, '{not json')
    expect(backfillGameResults()).toBe(0)
    expect(localStorage.getItem(GAMES_KEY)).toBe('{not json')

    localStorage.removeItem(MIGRATIONS_KEY)
    localStorage.setItem(GAMES_KEY, JSON.stringify({ not: 'an array' }))
    expect(backfillGameResults()).toBe(0)
    expect(localStorage.getItem(GAMES_KEY)).toBe(JSON.stringify({ not: 'an array' }))
  })

  it('skips malformed games without touching the rest', () => {
    const good = bustedGame({ id: 'good' })
    const bad = { id: 'bad', mode: 'team', teams: ['A', 'B'], scores: [0, 0], rounds: [{ pts: null }, null] }
    localStorage.setItem(GAMES_KEY, JSON.stringify([bad, good]))
    expect(backfillGameResults()).toBe(1)
    const [outBad, outGood] = read()
    expect(outBad).toEqual(bad)
    expect(outGood.winner).toBe(1)
  })

  it('handles games saved before multiplayer support, keeping their legacy fields', () => {
    const legacy = {
      id: 'old',
      teamKey: 'A::B',
      team1: 'A',
      team2: 'B',
      score1: -560,
      score2: 90,
      rounds: [
        { caller: 'A', suit: 'Hearts', tricks: 7, bidValue: 200, pts1: -200, pts2: 30 },
        { caller: 'A', suit: 'NT', tricks: 9, bidValue: 360, pts1: -360, pts2: 60 },
      ],
    }
    localStorage.setItem(GAMES_KEY, JSON.stringify([legacy]))
    expect(backfillGameResults()).toBe(1)
    const [out] = read()
    expect(out).toMatchObject({ team1: 'A', score1: -560, mode: 'team', teams: ['A', 'B'], winner: 1, losers: [0] })
    expect(getGamesForTeam('A::B')[0].winner).toBe(1)
  })
})

describe('getGameResult', () => {
  it('derives winners and losers for games saved before they were recorded', () => {
    expect(getGameResult(game({ winner: 1 }))).toEqual({ ended: true, winners: [1], losers: [0] })
    expect(getGameResult(game())).toEqual({ ended: false, winners: [], losers: [] })
  })

  it('credits a partner who also finished on 500 or more in an older call-a-partner game', () => {
    const individual = game({
      mode: 'individual',
      players: ['A', 'B', 'C', 'D', 'E'],
      scores: [540, 520, 30, 30, 30],
      winner: 0,
    })
    expect(getGameResult(individual).winners).toEqual([0, 1])
    expect(getGameResult(individual).losers).toEqual([2, 3, 4])
  })
})

describe('getGroupStats', () => {
  it('derives counts from the games, so nothing separate needs to be stored', () => {
    const group = { key: 'Blues::Reds', names: ['Reds', 'Blues'] }
    const games = [
      game({ id: '1', winner: 0 }),
      game({ id: '2', winner: 1, winners: [1], losers: [0] }),
      game({ id: '3' }),
    ]
    expect(getGroupStats(group, games)).toEqual({ wins: [1, 1], losses: [1, 1] })
  })
})
