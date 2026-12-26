// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import BackButtonHandler from '@/components/BackButtonHandler'
import { GameProvider } from '@/lib/game-context'
import { createIndividualGame, createTeamGame, getGameById, saveGame } from '@/lib/game-storage'
import GamePage from './GamePage'
import TeamGamesPage from './TeamGamesPage'

const native = vi.hoisted(() => ({ pressBack: null }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@capacitor/app', () => ({
  App: { addListener: async (_, fn) => { native.pressBack = fn }, exitApp: () => {} },
}))

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <GameProvider>
        <BackButtonHandler />
        <Routes>
          <Route path="/teams/:teamKey/games" element={<TeamGamesPage />} />
          <Route path="/game/:gameId" element={<GamePage />} />
        </Routes>
      </GameProvider>
    </MemoryRouter>
  )
}

const button = (name) => screen.getByRole('button', { name })
const pick = (group, n) => userEvent.click(within(screen.getByRole('group', { name: group })).getByRole('button', { name: String(n) }))

beforeEach(() => {
  localStorage.clear()
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} }
})
afterEach(cleanup)

it('three teams: asks who won the other tricks and scores each team for its own', async () => {
  const game = createTeamGame(['Ants', 'Bees', 'Cats'])
  renderApp(`/game/${game.id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Ants' }))
  await userEvent.click(button(/^7\s*200$/)) // 7 Hearts, worth 200
  await userEvent.click(button(/Next: Record Tricks/))

  expect(screen.getByText('WHO WON THE OTHER 3 TRICKS?')).toBeTruthy()
  expect(button('Confirm Round').disabled).toBe(true)
  await pick('Tricks won by Bees', 1)
  expect(within(screen.getByRole('group', { name: 'Tricks won by Cats' })).getByRole('button', { pressed: true }).textContent).toBe('2')

  // Changing the caller's tricks makes the split stale, so it has to be picked again.
  await pick('Tricks won by the calling side', 8)
  expect(button('Confirm Round').disabled).toBe(true)
  await pick('Tricks won by the calling side', 7)
  await pick('Tricks won by Cats', 2)
  await userEvent.click(button('Confirm Round'))

  const saved = getGameById(game.id)
  expect(saved.scores).toEqual([200, 10, 20])
  expect(saved.rounds[0]).toMatchObject({ callerTricksWon: 7, defenderTricks: [null, 1, 2], pts: [200, 10, 20] })
})

it('two teams: confirms straight away with no split to pick', async () => {
  const game = createTeamGame(['Ants', 'Bees'])
  renderApp(`/game/${game.id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Bees' }))
  await userEvent.click(button(/^7\s*200$/))
  await userEvent.click(button(/Next: Record Tricks/))
  expect(screen.queryByText(/WHO WON THE OTHER/)).toBeNull()
  await userEvent.click(button('Confirm Round'))
  expect(getGameById(game.id).scores).toEqual([30, 200])
})

it('call-a-partner: needs a partner, then scores both', async () => {
  const game = createIndividualGame(['Ann', 'Ben', 'Cy', 'Di', 'Ed'])
  renderApp(`/game/${game.id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Ann' }))
  await userEvent.click(button(/^7\s*200$/))
  await userEvent.click(button(/Next: Record Tricks/))
  expect(button('Confirm Round').disabled).toBe(true)
  await userEvent.click(button('Cy'))
  await userEvent.click(button('Ace of Spades'))
  await userEvent.click(button('Confirm Round'))
  expect(getGameById(game.id).scores).toEqual([200, 30, 200, 30, 30])
  expect(getGameById(game.id).rounds[0]).toMatchObject({ partnerIndex: 2, calledAceSuit: 'Spades' })
})

it('names the misère in the delete prompt, and the Android back button closes it', async () => {
  const game = createTeamGame(['Ants', 'Bees'])
  saveGame({ ...game, scores: [250, 0], rounds: [{ callerIndex: 0, suit: 'M', tricks: 0, pts: [250, 0] }] })
  renderApp(`/game/${game.id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Delete round 1' }))
  expect(screen.getByRole('alertdialog').textContent).toContain('Ants called Misère?')

  act(() => native.pressBack())
  expect(screen.queryByRole('alertdialog')).toBeNull()
  expect(getGameById(game.id).rounds).toHaveLength(1)

  await userEvent.click(button('Delete round 1'))
  await userEvent.click(button('Delete'))
  expect(getGameById(game.id)).toMatchObject({ rounds: [], scores: [0, 0] })
})

it('opens the games list, renames and deletes for a team with % in its name', async () => {
  const { teamKey } = createTeamGame(['100%', 'Bees'])
  renderApp(`/teams/${encodeURIComponent(teamKey)}/games`)
  expect(await screen.findByText('PREVIOUS GAMES (1)')).toBeTruthy()

  await userEvent.click(button('Edit names'))
  const input = screen.getByDisplayValue('Bees')
  await userEvent.clear(input)
  await userEvent.type(input, 'Wasps')
  await userEvent.click(button('Save'))
  expect(screen.getByText('Wasps', { selector: 'p.text-2xl' })).toBeTruthy()

  await userEvent.click(button('Delete game'))
  await userEvent.click(button('Delete'))
  expect(screen.getByText('PREVIOUS GAMES (0)')).toBeTruthy()
})
