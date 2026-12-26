// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { GameProvider, useGame } from './game-context'
import { backfillGameResults } from './game-migrations'
import { convertGameToTeams, convertGameToTwoHanded } from './game-convert'
import { createTeamGame, getGamesForTeam, getGroupStats, getTeams, renameGroupAndGames } from './game-storage'
import { isTwoHanded } from './game-sides'

const GAMES_KEY = '500-scorer-games'
const KEY = 'Blues::Reds'

const storedGames = () => JSON.parse(localStorage.getItem(GAMES_KEY))
const storedGame = (id) => storedGames().find((g) => g.id === id)
const group = () => getTeams().find((t) => t.key === KEY)
const stats = () => getGroupStats(group(), getGamesForTeam(KEY))

function renderGameHook() {
  return renderHook(() => useGame(), { wrapper: GameProvider })
}

function load(hook, id) {
  act(() => hook.result.current.loadGame(id))
}

function play(hook, callerIndex, suit, tricks, tricksWon) {
  act(() => hook.result.current.setBid(callerIndex, suit, tricks))
  act(() => hook.result.current.confirmRound(tricksWon))
}

/** Gives a game a starting score through a real round so replaying history agrees with the totals. */
function withScore(id, scores) {
  const all = storedGames()
  const game = all.find((g) => g.id === id)
  game.scores = scores
  game.rounds = [{ callerIndex: 0, suit: 'Spades', tricks: 6, bidValue: 40, callerTricksWon: 6, bidMade: true, pts: scores }]
  localStorage.setItem(GAMES_KEY, JSON.stringify(all))
}

function newTeamGame(overrides = {}) {
  return createTeamGame(['Reds', 'Blues'], { members: [['Alice', 'Bob'], ['Cara', 'Dan']], ...overrides })
}

beforeEach(() => {
  localStorage.clear()
})

describe('mixed group (team games and 2 player games under the same key)', () => {
  it('keeps both kinds of game in one group', () => {
    newTeamGame()
    newTeamGame({ twoHanded: true })
    expect(getTeams()).toHaveLength(1)
    expect(getGamesForTeam(KEY).map((g) => isTwoHanded(g)).sort()).toEqual([false, true])
  })

  const kinds = [
    ['team', {}],
    ['2 player', { twoHanded: true }],
  ]
  const endings = [
    ['exactly 500', { start: [0, 0], caller: 0, suit: 'Hearts', tricks: 10, won: 10, scores: [500, 0], winner: 0, winners: [0], losers: [1] }],
    ['past 500', { start: [0, 300], caller: 1, suit: 'Hearts', tricks: 10, won: 10, scores: [0, 800], winner: 1, winners: [1], losers: [0] }],
    ['exactly -500', { start: [0, 0], caller: 0, suit: 'Hearts', tricks: 10, won: 0, scores: [-500, 100], winner: 1, winners: [1], losers: [0] }],
    ['past -500', { start: [0, -300], caller: 1, suit: 'NT', tricks: 10, won: 0, scores: [100, -820], winner: 0, winners: [0], losers: [1] }],
  ]

  for (const [kind, options] of kinds) {
    for (const [label, e] of endings) {
      it(`ends a ${kind} game at ${label} and records winners and losers`, () => {
        // The other kind of game is already in the group, so the group really is mixed.
        newTeamGame({ twoHanded: !options.twoHanded })
        const game = newTeamGame(options)
        withScore(game.id, e.start)
        const hook = renderGameHook()
        load(hook, game.id)
        play(hook, e.caller, e.suit, e.tricks, e.won)

        const out = storedGame(game.id)
        expect(out.scores).toEqual(e.scores)
        expect(out.winner).toBe(e.winner)
        expect(out.winners).toEqual(e.winners)
        expect(out.losers).toEqual(e.losers)
        expect(out.endedAt).toBeTypeOf('number')
        expect(isTwoHanded(out)).toBe(!!options.twoHanded)
        expect(out.teamKey).toBe(KEY)
      })
    }
  }

  it('adds up wins and losses across both kinds', () => {
    const hook = renderGameHook()
    const results = [
      [{}, 0, 10, 10], // team: Reds reach 500
      [{}, 0, 10, 0], // team: Reds fall to -500
      [{ twoHanded: true }, 0, 10, 0], // 2 player: Reds fall to -500
      [{ twoHanded: true }, 1, 10, 10], // 2 player: Blues reach 500
    ]
    for (const [options, caller, tricks, won] of results) {
      const game = newTeamGame(options)
      load(hook, game.id)
      play(hook, caller, 'Hearts', tricks, won)
      expect(storedGame(game.id).winner).not.toBeNull()
    }
    newTeamGame() // unfinished games never count
    newTeamGame({ twoHanded: true })

    expect(getTeams()).toHaveLength(1)
    expect(getGamesForTeam(KEY)).toHaveLength(6)
    expect(stats()).toEqual({ wins: [1, 3], losses: [3, 1] })
  })

  it('counts both kinds when side names differ between them or sit in another order', () => {
    const hook = renderGameHook()
    const team = newTeamGame()
    load(hook, team.id)
    play(hook, 0, 'Hearts', 10, 10)
    // Typed in the opposite order, as 2 player: still lined up with the saved group.
    const swapped = createTeamGame(['Blues', 'Reds'], { twoHanded: true })
    expect(swapped.teams).toEqual(['Reds', 'Blues'])
    load(hook, swapped.id)
    play(hook, 0, 'Hearts', 10, 10)
    expect(stats()).toEqual({ wins: [2, 0], losses: [0, 2] })
  })
})

describe('games converted with "Change game mode"', () => {
  function startTeams() {
    const game = newTeamGame()
    const hook = renderGameHook()
    load(hook, game.id)
    return { game, hook }
  }

  it('team -> 2 player mid-game: reaching 500 ends the game and credits the right side', () => {
    const { game, hook } = startTeams()
    play(hook, 0, 'Hearts', 7, 7) // Reds 200
    play(hook, 1, 'Spades', 6, 6) // Blues 40 (+ defenders)
    const before = storedGame(game.id).scores
    expect(before[0]).toBeGreaterThan(0)

    act(() => hook.result.current.convertMode('twoHanded', { names: ['Alice', 'Blues'] }))
    expect(storedGame(game.id).scores).toEqual(before)
    expect(storedGame(game.id).winner).toBeNull()

    play(hook, 0, 'NT', 10, 10)
    const out = storedGame(game.id)
    expect(out.scores[0]).toBeGreaterThanOrEqual(500)
    expect(out.winner).toBe(0)
    expect(out.winners).toEqual([0])
    expect(out.losers).toEqual([1])
    expect(out.teams).toEqual(['Alice', 'Blues'])
    expect(stats()).toEqual({ wins: [1, 0], losses: [0, 1] })
  })

  it('team -> 2 player mid-game: reaching -500 ends the game and credits the other side', () => {
    const { game, hook } = startTeams()
    play(hook, 1, 'Hearts', 8, 8)
    act(() => hook.result.current.convertMode('twoHanded', {}))
    play(hook, 1, 'Hearts', 10, 0)
    play(hook, 1, 'Hearts', 10, 0)
    const out = storedGame(game.id)
    expect(out.scores[1]).toBeLessThanOrEqual(-500)
    expect(out.winner).toBe(0)
    expect(out.losers).toEqual([1])
    expect(stats()).toEqual({ wins: [1, 0], losses: [0, 1] })
  })

  it('2 player -> teams mid-game: reaching 500 and -500 both end the game', () => {
    for (const [caller, won, winner] of [[1, 10, 1], [1, 0, 0]]) {
      localStorage.clear()
      const game = newTeamGame({ twoHanded: true })
      const hook = renderGameHook()
      load(hook, game.id)
      play(hook, 0, 'Hearts', 6, 6)
      act(() => hook.result.current.convertMode('teams', { teams: ['Reds', 'Blues'], members: [['Alice', 'Bob'], ['Cara', 'Dan']] }))
      expect(isTwoHanded(storedGame(game.id))).toBe(false)
      play(hook, caller, 'Hearts', 10, won)
      if (won === 0) play(hook, caller, 'Hearts', 10, won)
      const out = storedGame(game.id)
      expect(out.winner).toBe(winner)
      expect(out.winners).toEqual([winner])
      expect(out.losers).toEqual([1 - winner])
      expect(stats().wins[winner]).toBe(1)
      expect(stats().losses[1 - winner]).toBe(1)
    }
  })

  it('round trip with renames: stats stay correct before, between and after conversions', () => {
    const hook = renderGameHook()
    // An earlier, finished team game: Blues won.
    const earlier = newTeamGame()
    load(hook, earlier.id)
    play(hook, 1, 'Hearts', 10, 10)
    expect(stats()).toEqual({ wins: [0, 1], losses: [1, 0] })

    const game = newTeamGame()
    load(hook, game.id)
    play(hook, 0, 'Hearts', 7, 7)
    expect(stats()).toEqual({ wins: [0, 1], losses: [1, 0] })

    act(() => hook.result.current.convertMode('twoHanded', { names: ['Alice', 'Blues'] }))
    expect(stats()).toEqual({ wins: [0, 1], losses: [1, 0] })
    act(() => hook.result.current.renameSides(['Alicia', 'Blues'], [['Alicia'], ['Blues']]))
    expect(group().names).toEqual(['Alicia', 'Blues'])
    expect(stats()).toEqual({ wins: [0, 1], losses: [1, 0] })

    act(() => hook.result.current.convertMode('teams', { teams: ['Alicia', 'Blues'], members: [['Alicia', 'Bob'], ['Cara', 'Dan']] }))
    expect(storedGame(game.id).modeHistory).toHaveLength(2)
    expect(stats()).toEqual({ wins: [0, 1], losses: [1, 0] })

    play(hook, 0, 'NT', 10, 10)
    expect(storedGame(game.id).winner).toBe(0)
    expect(storedGame(game.id).teams).toEqual(['Alicia', 'Blues'])
    expect(stats()).toEqual({ wins: [1, 1], losses: [1, 1] })
    expect(getTeams()).toHaveLength(1)
    expect(getGamesForTeam(KEY)).toHaveLength(2)
  })

  it('converting an already finished game keeps its result and the group counts', () => {
    const hook = renderGameHook()
    const game = newTeamGame()
    load(hook, game.id)
    play(hook, 0, 'Hearts', 10, 0)
    const before = stats()
    expect(before).toEqual({ wins: [0, 1], losses: [1, 0] })

    const two = convertGameToTwoHanded(storedGame(game.id), ['Alice', 'Bob'])
    expect(two.winner).toBe(1)
    expect(two.winners).toEqual([1])
    expect(two.losers).toEqual([0])
    const back = convertGameToTeams(two, { teams: ['Reds', 'Blues'] })
    expect(back.winners).toEqual([1])
    expect(back.losers).toEqual([0])

    localStorage.setItem(GAMES_KEY, JSON.stringify([two]))
    expect(stats()).toEqual(before)
    localStorage.setItem(GAMES_KEY, JSON.stringify([back]))
    expect(stats()).toEqual(before)
  })

  it('credits the right side when conversion names are the group names in the opposite order', () => {
    const hook = renderGameHook()
    const game = newTeamGame()
    load(hook, game.id)
    // Side 0 (Reds) is renamed to "Blues" and side 1 (Blues) to "Reds" while converting.
    act(() => hook.result.current.convertMode('twoHanded', { names: ['Blues', 'Reds'] }))
    play(hook, 0, 'Hearts', 10, 10)
    expect(storedGame(game.id).winner).toBe(0)
    expect(stats()).toEqual({ wins: [1, 0], losses: [0, 1] })
  })

  it('does not scramble a converted game when the group is renamed afterwards', () => {
    const hook = renderGameHook()
    const game = newTeamGame()
    load(hook, game.id)
    act(() => hook.result.current.convertMode('twoHanded', { names: ['Blues', 'Reds'] }))
    play(hook, 0, 'Hearts', 10, 10)
    const scores = storedGame(game.id).scores

    renameGroupAndGames(KEY, { names: ['Crimson', 'Navy'], members: [['Crimson'], ['Navy']] })
    const out = storedGame(game.id)
    expect(out.scores).toEqual(scores)
    expect(out.teams).toEqual(['Crimson', 'Navy'])
    expect(stats()).toEqual({ wins: [1, 0], losses: [0, 1] })
  })

  it('does not depend on the modeHistory snapshots, however many there are', () => {
    const hook = renderGameHook()
    const game = newTeamGame()
    load(hook, game.id)
    for (let i = 0; i < 7; i++) {
      act(() => hook.result.current.convertMode('twoHanded', {}))
      act(() => hook.result.current.convertMode('teams', { teams: ['Reds', 'Blues'], members: [['Alice', 'Bob'], ['Cara', 'Dan']] }))
    }
    const history = storedGame(game.id).modeHistory
    expect(history.length).toBeLessThanOrEqual(10)
    expect(history.length).toBeGreaterThan(0)

    // A snapshot holding old names in the opposite order must not be read as the game's sides.
    const all = storedGames()
    all[0].modeHistory = [{ ...history[0], teams: ['Blues', 'Reds'] }, ...history.slice(1)]
    localStorage.setItem(GAMES_KEY, JSON.stringify(all))
    load(hook, game.id)
    play(hook, 0, 'Hearts', 10, 10)

    const out = storedGame(game.id)
    expect(out.winner).toBe(0)
    expect(out.modeHistory[0].teams).toEqual(['Blues', 'Reds'])
    expect(stats()).toEqual({ wins: [1, 0], losses: [0, 1] })
  })

  it('credits an unfinished converted game that had crossed -500, keeping its modeHistory', () => {
    const game = newTeamGame()
    const converted = convertGameToTwoHanded(
      {
        ...game,
        scores: [-620, 120],
        rounds: [{ callerIndex: 0, suit: 'NT', tricks: 10, bidValue: 520, callerTricksWon: 0, bidMade: false, pts: [-620, 120] }],
      },
      ['Alice', 'Blues']
    )
    localStorage.setItem(GAMES_KEY, JSON.stringify([converted]))

    expect(backfillGameResults()).toBe(1)
    const out = storedGames()[0]
    expect(out.winner).toBe(1)
    expect(out.losers).toEqual([0])
    expect(out.modeHistory).toEqual(converted.modeHistory)
    expect(out.teams).toEqual(['Alice', 'Blues'])
    expect(out.twoHanded).toBe(true)
    expect(stats()).toEqual({ wins: [0, 1], losses: [1, 0] })
  })
})
