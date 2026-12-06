// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { GameProvider } from '@/lib/game-context'
import GamePage from './GamePage'
import StartPage from './StartPage'
import TeamGamesPage from './TeamGamesPage'

const GAMES_KEY = '500-scorer-games'
const TEAMS_KEY = '500-scorer-teams'
const KEY = 'Blues::Reds'

function game(id, overrides = {}) {
  return {
    id,
    mode: 'team',
    twoHanded: false,
    teamKey: KEY,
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

function group(overrides = {}) {
  return { key: KEY, names: ['Reds', 'Blues'], mode: 'team', twoHanded: false, members: [['Alice', 'Bob'], ['Cara', 'Dan']], createdAt: 1, ...overrides }
}

function seed(games, groups = [group()]) {
  localStorage.setItem(GAMES_KEY, JSON.stringify(games))
  localStorage.setItem(TEAMS_KEY, JSON.stringify(groups))
}

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <GameProvider>
        <Routes>
          <Route path="/" element={<StartPage />} />
          <Route path="/teams/:teamKey/games" element={<TeamGamesPage />} />
          <Route path="/game/:gameId" element={<GamePage />} />
        </Routes>
      </GameProvider>
    </MemoryRouter>
  )
}

const storedGames = () => JSON.parse(localStorage.getItem(GAMES_KEY))
const storedGroups = () => JSON.parse(localStorage.getItem(TEAMS_KEY))

beforeEach(() => localStorage.clear())
afterEach(() => cleanup())

describe('win/loss counts on the games list', () => {
  it('counts a -500 finish as a win for the other side and a loss for the busted side', async () => {
    seed([
      game('a', { scores: [-520, 100], winner: 1, winners: [1], losers: [0] }),
      game('b', { scores: [510, 20], winner: 0, winners: [0], losers: [1] }),
      game('c', { scores: [520, 20], winner: 0 }),
    ])
    renderApp(`/teams/${KEY}/games`)
    const reds = (await screen.findByText('Reds', { selector: 'p.text-2xl' })).parentElement
    const blues = screen.getByText('Blues', { selector: 'p.text-2xl' }).parentElement
    expect(within(reds).getByTestId('wins').textContent).toBe('2')
    expect(within(reds).getByTestId('losses').textContent).toBe('1')
    expect(within(blues).getByTestId('wins').textContent).toBe('1')
    expect(within(blues).getByTestId('losses').textContent).toBe('2')
  })

  it('counts games saved by older versions (winner only) as a win for that side and a loss for the rest', async () => {
    seed([game('c', { scores: [520, 20], winner: 0 }), game('d', { scores: [20, 520], winner: 1 })])
    renderApp(`/teams/${KEY}/games`)
    const reds = (await screen.findByText('Reds', { selector: 'p.text-2xl' })).parentElement
    expect(within(reds).getByTestId('wins').textContent).toBe('1')
    expect(within(reds).getByTestId('losses').textContent).toBe('1')
  })

  it('credits both the caller and the partner of a call-a-partner game', async () => {
    const names = ['A', 'B', 'C', 'D', 'E']
    seed(
      [{ ...game('i1', { mode: 'individual', teamKey: 'A::B::C::D::E', scores: [520, 500, 10, 10, 10], winner: 0 }), players: names }],
      [{ key: 'A::B::C::D::E', names, mode: 'individual', createdAt: 1 }]
    )
    renderApp('/teams/A%3A%3AB%3A%3AC%3A%3AD%3A%3AE/games')
    const b = (await screen.findByText('B', { selector: 'p.text-2xl' })).parentElement
    expect(within(b).getByTestId('wins').textContent).toBe('1')
  })

  it('counts a game by team name when it was saved in a different order than the group', async () => {
    seed([game('swapped', { teams: ['Blues', 'Reds'], scores: [510, 20], winner: 0 })])
    renderApp(`/teams/${KEY}/games`)
    const blues = (await screen.findByText('Blues', { selector: 'p.text-2xl' })).parentElement
    const reds = screen.getByText('Reds', { selector: 'p.text-2xl' }).parentElement
    expect(within(blues).getByTestId('wins').textContent).toBe('1')
    expect(within(reds).getByTestId('wins').textContent).toBe('0')
  })

  it('shows wins and losses on the home screen too', async () => {
    seed([game('a', { scores: [-520, 100], winner: 1, winners: [1], losers: [0] })])
    renderApp('/')
    expect(await screen.findByText(/Reds:/)).toBeTruthy()
    expect(screen.getByTestId(`home-wins-${KEY}-0`).textContent).toBe('0')
    expect(screen.getByTestId(`home-losses-${KEY}-0`).textContent).toBe('1')
    expect(screen.getByTestId(`home-wins-${KEY}-1`).textContent).toBe('1')
  })
})

describe('starting a game after renaming a team', () => {
  it('stays in the same group so the win/loss counts keep adding up', async () => {
    const user = userEvent.setup()
    seed([game('a', { scores: [510, 20], winner: 0 })], [group({ names: ['Crimson', 'Blues'] })])
    localStorage.setItem(
      GAMES_KEY,
      JSON.stringify([game('a', { teams: ['Crimson', 'Blues'], scores: [510, 20], winner: 0 })])
    )
    renderApp(`/teams/${KEY}/games`)
    await user.click(await screen.findByRole('button', { name: /Start New Game/ }))
    await user.click(await screen.findByRole('button', { name: /Start Game/ }))

    expect(storedGroups()).toHaveLength(1)
    const games = storedGames()
    expect(games).toHaveLength(2)
    expect(games.every((g) => g.teamKey === KEY)).toBe(true)
  })
})

describe('game screen once a game is decided', () => {
  it('hides the bidding controls when the first side has won', async () => {
    seed([game('g1', { scores: [510, 20], winner: 0, rounds: [{ callerIndex: 0, suit: 'Hearts', tricks: 10, bidValue: 500, callerTricksWon: 10, bidMade: true, pts: [510, 20] }] })])
    renderApp('/game/g1')
    expect(await screen.findByText('Reds Won')).toBeTruthy()
    expect(screen.queryByText("WHO'S CALLING?")).toBeNull()
  })

  it('explains a loss by -500 in the results', async () => {
    seed([game('g1', { scores: [-520, 100], winner: 1, winners: [1], losers: [0], rounds: [{ callerIndex: 0, suit: 'NT', tricks: 10, bidValue: 520, callerTricksWon: 0, bidMade: false, pts: [-520, 100] }] })])
    renderApp('/game/g1')
    expect(await screen.findByText('Blues Won')).toBeTruthy()
    expect(screen.getByText(/Reds reached -500/)).toBeTruthy()
    expect(screen.queryByText("WHO'S CALLING?")).toBeNull()
  })
})
