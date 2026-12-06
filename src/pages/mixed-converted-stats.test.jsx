// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { GameProvider, useGame } from '@/lib/game-context'
import { createTeamGame } from '@/lib/game-storage'
import GamePage from './GamePage'
import StartPage from './StartPage'
import TeamGamesPage from './TeamGamesPage'

const GAMES_KEY = '500-scorer-games'
const KEY = 'Blues::Reds'
const members = [['Alice', 'Bob'], ['Cara', 'Dan']]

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

function finish(hook, options, caller, tricksWon) {
  const game = createTeamGame(['Reds', 'Blues'], { members, ...options })
  act(() => hook.result.current.loadGame(game.id))
  act(() => hook.result.current.setBid(caller, 'Hearts', 10))
  act(() => hook.result.current.confirmRound(tricksWon))
  return game
}

function counts(scope) {
  return {
    wins: scope.wins.map((el) => el.textContent),
    losses: scope.losses.map((el) => el.textContent),
  }
}

const storedGame = (id) => JSON.parse(localStorage.getItem(GAMES_KEY)).find((g) => g.id === id)

beforeEach(() => localStorage.clear())
afterEach(() => cleanup())

describe('win/loss counts for a mixed group (team and 2 player games)', () => {
  function playMixedGroup() {
    const hook = renderHook(() => useGame(), { wrapper: GameProvider })
    finish(hook, {}, 0, 10) // team: Reds reach 500
    finish(hook, {}, 0, 0) // team: Reds reach -500
    finish(hook, { twoHanded: true }, 0, 0) // 2 player: Reds reach -500
    finish(hook, { twoHanded: true }, 1, 10) // 2 player: Blues reach 500
    createTeamGame(['Reds', 'Blues'], { members }) // in progress, never counted
    hook.unmount()
  }

  it('adds up across both kinds on the games list', async () => {
    playMixedGroup()
    renderApp(`/teams/${KEY}/games`)
    const reds = (await screen.findByText('Reds', { selector: 'p.text-2xl' })).parentElement
    const blues = screen.getByText('Blues', { selector: 'p.text-2xl' }).parentElement
    expect(within(reds).getByTestId('wins').textContent).toBe('1')
    expect(within(reds).getByTestId('losses').textContent).toBe('3')
    expect(within(blues).getByTestId('wins').textContent).toBe('3')
    expect(within(blues).getByTestId('losses').textContent).toBe('1')
    expect(screen.getByText('PREVIOUS GAMES (5)')).toBeTruthy()
  })

  it('adds up across both kinds on the home screen, in a single group row', async () => {
    playMixedGroup()
    renderApp('/')
    expect(await screen.findByText(/Reds:/)).toBeTruthy()
    expect(screen.getAllByText(/Reds:/)).toHaveLength(1)
    expect(counts({
      wins: [screen.getByTestId(`home-wins-${KEY}-0`), screen.getByTestId(`home-wins-${KEY}-1`)],
      losses: [screen.getByTestId(`home-losses-${KEY}-0`), screen.getByTestId(`home-losses-${KEY}-1`)],
    })).toEqual({ wins: ['1', '3'], losses: ['3', '1'] })
  })

  it('labels each game with its result colour regardless of kind', async () => {
    playMixedGroup()
    renderApp(`/teams/${KEY}/games`)
    await screen.findByText('PREVIOUS GAMES (5)')
    const cards = screen.getAllByRole('listitem')
    expect(cards).toHaveLength(5)
    expect(document.querySelectorAll('.text-green-400')).toHaveLength(4)
    expect(document.querySelectorAll('.text-red-400')).toHaveLength(4)
  })
})

describe('win/loss counts around a mode conversion', () => {
  async function convertViaDialog(user, names) {
    await user.click(await screen.findByRole('button', { name: 'Change game mode' }))
    const dialog = await screen.findByRole('alertdialog')
    const inputs = within(dialog).getAllByRole('textbox')
    for (const [i, name] of names.entries()) {
      await user.clear(inputs[i])
      await user.type(inputs[i], name)
    }
    await user.click(within(dialog).getByRole('button', { name: 'Switch mode' }))
  }

  it('keeps the same counts on the games list and home screen before and after converting mid-game', async () => {
    const user = userEvent.setup()
    const hook = renderHook(() => useGame(), { wrapper: GameProvider })
    finish(hook, {}, 1, 10) // Blues win an earlier team game
    const open = createTeamGame(['Reds', 'Blues'], { members })
    act(() => hook.result.current.loadGame(open.id))
    act(() => hook.result.current.setBid(0, 'Hearts', 7))
    act(() => hook.result.current.confirmRound(7))
    hook.unmount()

    const listCounts = async () => {
      const reds = (await screen.findByText(/^Reds$|^Alice$/, { selector: 'p.text-2xl' })).parentElement
      const blues = screen.getByText('Blues', { selector: 'p.text-2xl' }).parentElement
      return [reds, blues].map((el) => [within(el).getByTestId('wins').textContent, within(el).getByTestId('losses').textContent])
    }

    renderApp(`/teams/${KEY}/games`)
    expect(await listCounts()).toEqual([['0', '1'], ['1', '0']])
    cleanup()

    renderApp(`/game/${open.id}`)
    await convertViaDialog(user, ['Alice', 'Blues'])
    expect(storedGame(open.id)).toMatchObject({ twoHanded: true, teams: ['Alice', 'Blues'] })
    expect(storedGame(open.id).modeHistory).toHaveLength(1)
    cleanup()

    renderApp(`/teams/${KEY}/games`)
    expect(await listCounts()).toEqual([['0', '1'], ['1', '0']])
    cleanup()

    renderApp('/')
    expect(await screen.findByText(/Reds:/)).toBeTruthy()
    expect(screen.getByTestId(`home-wins-${KEY}-1`).textContent).toBe('1')
    expect(screen.getByTestId(`home-losses-${KEY}-0`).textContent).toBe('1')
  })

  it('shows the converted game result in the right column once it is finished', async () => {
    const hook = renderHook(() => useGame(), { wrapper: GameProvider })
    const game = createTeamGame(['Reds', 'Blues'], { members })
    act(() => hook.result.current.loadGame(game.id))
    act(() => hook.result.current.convertMode('twoHanded', { names: ['Alice', 'Blues'] }))
    act(() => hook.result.current.setBid(0, 'Hearts', 10))
    act(() => hook.result.current.confirmRound(0))
    act(() => hook.result.current.convertMode('teams', { teams: ['Alice', 'Blues'], members }))
    hook.unmount()

    expect(storedGame(game.id)).toMatchObject({ winner: 1, winners: [1], losers: [0], scores: [-500, 100] })
    renderApp(`/teams/${KEY}/games`)
    const reds = (await screen.findByText('Reds', { selector: 'p.text-2xl' })).parentElement
    expect(within(reds).getByTestId('losses').textContent).toBe('1')
    expect(within(screen.getByText('Blues', { selector: 'p.text-2xl' }).parentElement).getByTestId('wins').textContent).toBe('1')
  })
})
