// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { GameProvider, useGame } from './game-context'
import { createIndividualGame, createTeamGame, getGamesForTeam, getTeams, renameGroupAndGames } from './game-storage'
import { determineResult } from './game-rules'

const GAMES_KEY = '500-scorer-games'
const TEAMS_KEY = '500-scorer-teams'

function seedGame(overrides = {}) {
  const scores = overrides.scores ?? [0, 0]
  const game = {
    id: 'g1',
    mode: 'team',
    twoHanded: false,
    teamKey: 'Blues::Reds',
    teams: ['Reds', 'Blues'],
    members: [['Alice', 'Bob'], ['Cara', 'Dan']],
    scores,
    rounds: [{ callerIndex: 0, suit: 'Spades', tricks: 6, bidValue: 40, callerTricksWon: 6, bidMade: true, pts: scores }],
    currentRound: null,
    winner: null,
    startedAt: 1700000000000,
    winMode: 'points',
    firstDealerIndex: 0,
    ...overrides,
  }
  localStorage.setItem(GAMES_KEY, JSON.stringify([game]))
  localStorage.setItem(
    TEAMS_KEY,
    JSON.stringify([{ key: 'Blues::Reds', names: game.teams, mode: 'team', members: game.members, createdAt: 1 }])
  )
  return game
}

function setup() {
  const hook = renderHook(() => useGame(), { wrapper: GameProvider })
  act(() => {
    hook.result.current.loadGame('g1')
  })
  return hook
}

const saved = () => JSON.parse(localStorage.getItem(GAMES_KEY))[0]

function play(hook, callerIndex, suit, tricks, tricksWon, details) {
  act(() => hook.result.current.setBid(callerIndex, suit, tricks))
  act(() => hook.result.current.confirmRound(tricksWon, details))
}

beforeEach(() => {
  localStorage.clear()
})

describe('play to 500: reaching the target', () => {
  it('ends the game when a side lands on exactly 500', () => {
    seedGame()
    const hook = setup()
    play(hook, 1, 'Hearts', 10, 10)
    expect(saved().scores).toEqual([0, 500])
    expect(saved().winner).toBe(1)
  })

  it('ends the game when a side goes past 500', () => {
    seedGame({ scores: [0, 300] })
    const hook = setup()
    play(hook, 1, 'Hearts', 10, 10)
    expect(saved().scores).toEqual([0, 800])
    expect(saved().winner).toBe(1)
  })

  it('records the win for the first-listed side (index 0 is a valid winner)', () => {
    seedGame()
    const hook = setup()
    play(hook, 0, 'Hearts', 10, 10)
    expect(saved().winner).toBe(0)
    expect(saved().endedAt).toBeTypeOf('number')
  })
})

describe('play to 500: reaching -500', () => {
  it('ends the game when a side drops to exactly -500 and credits the other side', () => {
    seedGame()
    const hook = setup()
    play(hook, 0, 'Hearts', 10, 0)
    expect(saved().scores[0]).toBe(-500)
    expect(saved().winner).toBe(1)
    expect(saved().endedAt).toBeTypeOf('number')
  })

  it('ends the game when a side drops below -500', () => {
    seedGame({ scores: [-300, 0] })
    const hook = setup()
    play(hook, 0, 'NT', 10, 0)
    expect(saved().scores[0]).toBe(-820)
    expect(saved().winner).toBe(1)
  })

  it('works for a side other than the first one', () => {
    seedGame()
    const hook = setup()
    play(hook, 1, 'Hearts', 10, 0)
    expect(saved().scores[1]).toBe(-500)
    expect(saved().winner).toBe(0)
  })

  it('ends a two-handed game the same way', () => {
    seedGame({ twoHanded: true, members: [['Reds'], ['Blues']] })
    const hook = setup()
    play(hook, 0, 'Hearts', 10, 0)
    expect(saved().winner).toBe(1)
  })

  it('does not end a game at -499', () => {
    seedGame({ scores: [-459, 0] })
    const hook = setup()
    play(hook, 0, 'Spades', 6, 0)
    expect(saved().scores[0]).toBe(-499)
    expect(saved().winner).toBeNull()
  })

  it('does not apply to "highest after X hands" games', () => {
    seedGame({ winMode: 'hands', targetHands: 6 })
    const hook = setup()
    play(hook, 0, 'Hearts', 10, 0)
    expect(saved().scores[0]).toBe(-500)
    expect(saved().winner).toBeNull()
  })

  it('treats a three-team game as a loss for the busted side only', () => {
    seedGame({
      teams: ['A', 'B', 'C'],
      teamKey: 'A::B::C',
      members: [['a', 'a2'], ['b', 'b2'], ['c', 'c2']],
      scores: [0, 0, 0],
    })
    const hook = setup()
    play(hook, 2, 'Hearts', 10, 0, { defenderTricks: [6, 4, null] })
    expect(saved().scores[2]).toBe(-500)
    expect(saved().winner).toBe(0)
  })
})

describe('determineResult', () => {
  it('handles both ends of the range', () => {
    expect(determineResult([499, 0]).winner).toBeNull()
    expect(determineResult([500, 0]).winner).toBe(0)
    expect(determineResult([0, 501]).winner).toBe(1)
    expect(determineResult([-499, 0]).winner).toBeNull()
    expect(determineResult([-500, 0]).winner).toBe(1)
    expect(determineResult([0, -501]).winner).toBe(0)
  })

  it('prefers a side that reached 500 over a side at -500', () => {
    expect(determineResult([-500, 500, 0]).winner).toBe(1)
  })
})

describe('undoing and editing rounds', () => {
  it('re-opens a game when the deciding round is deleted, for both 500 and -500', () => {
    seedGame()
    const hook = setup()
    play(hook, 0, 'Hearts', 10, 0)
    expect(saved().winner).toBe(1)

    act(() => hook.result.current.deleteRound(1))
    expect(saved().scores).toEqual([0, 0])
    expect(saved().winner).toBeNull()
    expect(saved().endedAt).toBeUndefined()

    play(hook, 1, 'Hearts', 10, 10)
    expect(saved().winner).toBe(1)
    act(() => hook.result.current.deleteRound(1))
    expect(saved().winner).toBeNull()
  })

  it('re-evaluates the result when an earlier round is removed from a finished game', () => {
    seedGame({ scores: [-470, 0] })
    const hook = setup()
    play(hook, 0, 'Spades', 6, 0)
    expect(saved().scores[0]).toBe(-510)
    expect(saved().winner).toBe(1)
    act(() => hook.result.current.deleteRound(0))
    expect(saved().winner).toBeNull()
  })
})

describe('the play-to-500 setting is saved and read', () => {
  it('persists winMode on new games and defaults old games without one to play to 500', () => {
    const team = createTeamGame(['A', 'B'], {})
    expect(JSON.parse(localStorage.getItem(GAMES_KEY)).find((g) => g.id === team.id).winMode).toBe('points')
    const hands = createTeamGame(['C', 'D'], { winMode: 'hands', targetHands: 6 })
    expect(JSON.parse(localStorage.getItem(GAMES_KEY)).find((g) => g.id === hands.id)).toMatchObject({
      winMode: 'hands',
      targetHands: 6,
    })

    seedGame({ winMode: undefined, targetHands: undefined })
    const hook = setup()
    play(hook, 0, 'Hearts', 10, 0)
    expect(saved().winner).toBe(1)
  })
})

describe('call-a-partner (individual) games', () => {
  it('records both the caller and the partner as winners', () => {
    const game = createIndividualGame(['A', 'B', 'C', 'D', 'E'], {})
    const hook = renderHook(() => useGame(), { wrapper: GameProvider })
    act(() => hook.result.current.loadGame(game.id))
    act(() => hook.result.current.setBid(0, 'Hearts', 10))
    act(() => hook.result.current.confirmRound(10, { partnerIndex: 1, calledAceSuit: 'Spades' }))
    const out = JSON.parse(localStorage.getItem(GAMES_KEY))[0]
    expect(out.scores.slice(0, 2)).toEqual([500, 500])
    expect(out.winners).toEqual([0, 1])
  })

  it('credits the defenders when the caller side busts', () => {
    const game = createIndividualGame(['A', 'B', 'C', 'D', 'E'], {})
    const hook = renderHook(() => useGame(), { wrapper: GameProvider })
    act(() => hook.result.current.loadGame(game.id))
    act(() => hook.result.current.setBid(0, 'Hearts', 10))
    act(() => hook.result.current.confirmRound(0, { partnerIndex: 1, calledAceSuit: 'Spades' }))
    const out = JSON.parse(localStorage.getItem(GAMES_KEY))[0]
    expect(out.scores.slice(0, 2)).toEqual([-500, -500])
    expect(out.losers).toEqual([0, 1])
    expect(out.winners).toEqual([2, 3, 4])
  })
})

describe('team identity used for stats', () => {
  it('keeps new games in the same group after the group has been renamed', () => {
    createTeamGame(['Reds', 'Blues'], {})
    const [group] = getTeams()
    renameGroupAndGames(group.key, { names: ['Crimson', 'Blues'], members: group.members })

    createTeamGame(['Crimson', 'Blues'], { teamKey: group.key })

    expect(getTeams()).toHaveLength(1)
    expect(getGamesForTeam(group.key)).toHaveLength(2)
  })

  it('lines a new game up with the saved group order when names are typed in a different order', () => {
    createTeamGame(['Reds', 'Blues'], {})
    const game = createTeamGame(['Blues', 'Reds'], {
      members: [['Cara', 'Dan'], ['Alice', 'Bob']],
      firstDealerIndex: 1,
    })
    expect(game.teams).toEqual(['Reds', 'Blues'])
    expect(game.members).toEqual([['Alice', 'Bob'], ['Cara', 'Dan']])
    // Seat 1 was Reds' first player in the typed order (Blues, Reds): Reds' Alice.
    expect(game.firstDealerIndex).toBe(0)
    expect(getTeams()).toHaveLength(1)
  })
})
