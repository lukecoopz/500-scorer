/** Saved groups and games. A group is a set of sides that play together; its games point to it by `teamKey`. */
import { DEFAULT_TARGET_HANDS, getGameResult } from './game-rules'
import {
  defaultSideNames,
  fillMembers,
  fillNames,
  getSideNames,
  isTwoHanded,
  matchByName,
  moveSeat,
  sideOrderInGroup,
} from './game-sides'

export const STORAGE_KEYS = {
  TEAMS: '500-scorer-teams',
  GAMES: '500-scorer-games',
}

/** Throws on unreadable data, so that a write never replaces it with an empty list. */
function load(key) {
  return JSON.parse(localStorage.getItem(key) || '[]')
}

function save(key, list) {
  localStorage.setItem(key, JSON.stringify(list))
}

/** Upgrades a legacy (pre-multiplayer) 2-team game record to the generalized shape. No-op for current-shape games. */
export function normalizeGame(game) {
  if (!game || game.mode) return game
  return {
    ...game,
    mode: 'team',
    teams: [game.team1, game.team2],
    scores: [game.score1 ?? 0, game.score2 ?? 0],
    rounds: (game.rounds || []).map((r) => ({
      ...r,
      callerIndex: r.caller === game.team2 ? 1 : 0,
      pts: [r.pts1 ?? 0, r.pts2 ?? 0],
    })),
    currentRound: game.currentRound
      ? { ...game.currentRound, callerIndex: game.currentRound.caller === game.team2 ? 1 : 0 }
      : null,
    winner: game.winner === 1 ? 0 : game.winner === 2 ? 1 : null,
  }
}

export function getTeams() {
  try {
    return load(STORAGE_KEYS.TEAMS).map((t) => ({
      ...t,
      names: t.names || [t.team1, t.team2],
      mode: t.mode || 'team',
    }))
  } catch {
    return []
  }
}

export function updateGroupDisplay(teamKey, { names, members }) {
  const all = load(STORAGE_KEYS.TEAMS)
  const group = all.find((t) => t.key === teamKey)
  if (!group) return
  if (names) group.names = names
  if (members) group.members = members
  save(STORAGE_KEYS.TEAMS, all)
}

export function renameGroupAndGames(teamKey, { names, members }) {
  const previous = getTeams().find((t) => t.key === teamKey)
  updateGroupDisplay(teamKey, { names, members })
  const next = load(STORAGE_KEYS.GAMES).map((stored) => {
    if (stored.teamKey !== teamKey) return stored
    const g = normalizeGame(stored)
    // A game saved with its sides in another order keeps that order: each side gets its own new name.
    const order = sideOrderInGroup(g, previous?.names)
    const gameNames = order.map((j, i) => names[j] ?? getSideNames(g)[i])
    if (g.mode === 'individual') return { ...g, players: gameNames }
    // A group can hold games converted between team and two-handed, so each game keeps its own member shape.
    if (isTwoHanded(g)) return { ...g, teams: gameNames, members: gameNames.map((n) => [n]) }
    const gameMembers = members ? order.map((j) => members[j]) : undefined
    const fitsTeams = gameMembers?.every((row) => (row?.length || 0) > 1)
    return { ...g, teams: gameNames, ...(fitsTeams ? { members: gameMembers } : {}) }
  })
  save(STORAGE_KEYS.GAMES, next)
}

export function deleteGroup(teamKey) {
  const teams = load(STORAGE_KEYS.TEAMS).filter((t) => t.key !== teamKey)
  const games = load(STORAGE_KEYS.GAMES).filter((g) => g.teamKey !== teamKey)
  save(STORAGE_KEYS.TEAMS, teams)
  save(STORAGE_KEYS.GAMES, games)
}

export function getGamesForTeam(teamKey) {
  try {
    return load(STORAGE_KEYS.GAMES)
      .filter((g) => g.teamKey === teamKey)
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
      .map(normalizeGame)
  } catch {
    return []
  }
}

export function getGameById(gameId) {
  try {
    return normalizeGame(load(STORAGE_KEYS.GAMES).find((g) => g.id === gameId))
  } catch {
    return null
  }
}

export function saveGame(game) {
  const all = load(STORAGE_KEYS.GAMES)
  const idx = all.findIndex((g) => g.id === game.id)
  if (idx >= 0) all[idx] = game
  else all.push(game)
  save(STORAGE_KEYS.GAMES, all)
}

export function deleteGame(gameId) {
  save(STORAGE_KEYS.GAMES, load(STORAGE_KEYS.GAMES).filter((g) => g.id !== gameId))
}

/** Wins and losses per side of a group, derived from its games (nothing separate is stored). */
export function getGroupStats(group, games) {
  const size = group?.names?.length || 0
  const wins = new Array(size).fill(0)
  const losses = new Array(size).fill(0)
  for (const game of games || []) {
    const result = getGameResult(game)
    if (!result.ended) continue
    const order = sideOrderInGroup(game, group?.names)
    for (const i of result.winners) if (order[i] < size) wins[order[i]]++
    for (const i of result.losers) if (order[i] < size) losses[order[i]]++
  }
  return { wins, losses }
}

function namesKey(names) {
  return names.map((n) => n.trim()).sort().join('::')
}

/**
 * The saved group a new game belongs to: the one it was started from, else the one currently showing the typed
 * names (in any order). A group's `key` is only an ID. It starts out as the first names, but renaming the group
 * does not change it, so it must never be compared with names.
 *
 * `order` lines the typed sides up with the group's, so side `i` of every game in a group is the same team.
 */
function resolveGroup(typedNames, mode, teamKey) {
  const groups = getTeams()
  const typed = namesKey(typedNames)
  const group =
    groups.find((t) => t.key === teamKey) ?? groups.find((t) => t.mode === mode && namesKey(t.names) === typed)
  const ownOrder = typedNames.map((_, i) => i)
  if (group) return { group, key: group.key, order: matchByName(group.names, typedNames) ?? ownOrder }
  const isKeyTaken = groups.some((t) => t.key === typed)
  return { key: isKeyTaken ? `${typed}::${crypto.randomUUID()}` : typed, order: ownOrder }
}

function createGame(mode, typedNames, options, buildSides) {
  const { group, key, order } = resolveGroup(typedNames, mode, options.teamKey)
  const names = order.map((i) => typedNames[i])
  const { groupFields, gameFields } = buildSides(names, order)

  if (!group) {
    save(STORAGE_KEYS.TEAMS, [...load(STORAGE_KEYS.TEAMS), { key, names, mode, ...groupFields, createdAt: Date.now() }])
  } else if (groupFields.members && isTwoHanded(group) === groupFields.twoHanded) {
    // A group can hold both team and two-handed games; only its own kind updates the remembered players.
    updateGroupDisplay(key, { members: groupFields.members })
  }

  const winMode = options.winMode === 'hands' ? 'hands' : 'points'
  const game = {
    id: crypto.randomUUID(),
    mode,
    teamKey: key,
    ...gameFields,
    scores: names.map(() => 0),
    rounds: [],
    currentRound: null,
    winner: null,
    startedAt: Date.now(),
    winMode,
    targetHands: winMode === 'hands' ? Math.max(1, Number(options.targetHands) || DEFAULT_TARGET_HANDS) : undefined,
    firstDealerIndex: moveSeat(options.firstDealerIndex ?? 0, order),
  }
  saveGame(game)
  return game
}

/** Team game: fixed partners (2 or 3 teams of 2), or two-handed (2 solo sides). */
export function createTeamGame(teamNames, options = {}) {
  const twoHanded = !!options.twoHanded
  const typed = fillNames(teamNames, defaultSideNames(teamNames.length, twoHanded))
  return createGame('team', typed, options, (names, order) => {
    const typedMembers = order.map((i) => options.members?.[i])
    const members = twoHanded
      ? names.map((n, t) => [typedMembers[t]?.[0]?.trim() || n])
      : fillMembers(typedMembers, null, names)
    return { groupFields: { members, twoHanded }, gameFields: { twoHanded, teams: names, members } }
  })
}

/** Individual game: no fixed partners - the caller calls an ace for a partner each hand. */
export function createIndividualGame(playerNames, options = {}) {
  const typed = fillNames(playerNames, defaultSideNames(playerNames.length, true))
  return createGame('individual', typed, options, (names) => ({ groupFields: {}, gameFields: { players: names } }))
}
