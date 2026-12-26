// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { createIndividualGame, createTeamGame, deleteGroup, getGamesForTeam, getTeams, renameGroupAndGames } from './game-storage'

beforeEach(() => localStorage.clear())

it('typing the current names of a renamed group joins it', () => {
  const { teamKey } = createTeamGame(['A', 'B'])
  renameGroupAndGames(teamKey, { names: ['Cats', 'Dogs'] })
  expect(createTeamGame(['Dogs', 'Cats']).teamKey).toBe(teamKey)
  expect(getTeams()).toHaveLength(1)
})

it('typing the old names of a renamed group starts a separate group', () => {
  const { teamKey } = createTeamGame(['A', 'B'])
  renameGroupAndGames(teamKey, { names: ['Cats', 'Dogs'] })
  const fresh = createTeamGame(['A', 'B'])
  expect(fresh.teamKey).not.toBe(teamKey)
  expect(getTeams().map((t) => t.names)).toEqual([['Cats', 'Dogs'], ['A', 'B']])
  expect(getGamesForTeam(teamKey)).toHaveLength(1)
  expect(createTeamGame(['A', 'B']).teamKey).toBe(fresh.teamKey)
})

it('a two-handed game in a team group keeps the saved team members', () => {
  const members = [['a', 'b'], ['c', 'd']]
  createTeamGame(['A', 'B'], { members })
  createTeamGame(['A', 'B'], { twoHanded: true })
  expect(getTeams()).toHaveLength(1)
  expect(getTeams()[0]).toMatchObject({ members, twoHanded: false })
})

it('keeps call-a-partner games apart from team games with the same names', () => {
  const team = createTeamGame(['A', 'B', 'C'])
  const individual = createIndividualGame(['A', 'B', 'C'])
  expect(individual.teamKey).not.toBe(team.teamKey)
})

it('does not overwrite saved data it cannot read', () => {
  localStorage.setItem('500-scorer-teams', '{broken')
  expect(() => deleteGroup('x')).toThrow()
  expect(localStorage.getItem('500-scorer-teams')).toBe('{broken')
})
