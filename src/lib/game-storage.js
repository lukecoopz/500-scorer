const STORAGE_KEYS = {
  TEAMS: '500-scorer-teams',
  GAMES: '500-scorer-games',
}

// 500 scoring table (Australian rules - Pagat)
export const BID_VALUES = {
  Spades: { 6: 40, 7: 140, 8: 240, 9: 340, 10: 440 },
  Clubs: { 6: 60, 7: 160, 8: 260, 9: 360, 10: 460 },
  Diamonds: { 6: 80, 7: 180, 8: 280, 9: 380, 10: 480 },
  Hearts: { 6: 100, 7: 200, 8: 300, 9: 400, 10: 500 },
  NT: { 6: 120, 7: 220, 8: 320, 9: 420, 10: 520 },
  M: { misere: 250 },
  DM: { doubleMisere: 350 },
  OM: { openMisere: 500 },
  DOM: { doubleOpenMisere: 1000 },
}

export const SUITS = ['Spades', 'Clubs', 'Diamonds', 'Hearts', 'NT', 'M', 'DM', 'OM', 'DOM']
export const MISERE_SUITS = ['M', 'DM', 'OM', 'DOM']
export const TRICK_OPTIONS = [6, 7, 8, 9, 10]
export const TEAM_COUNTS = [2, 3]
export const MIN_INDIVIDUAL_PLAYERS = 3
export const MAX_INDIVIDUAL_PLAYERS = 8
export const DEFAULT_INDIVIDUAL_PLAYERS = 5
export const DEFAULT_TARGET_HANDS = 4
export const PLAYERS_PER_TEAM = 2

export function isMisereSuit(suit) {
  return MISERE_SUITS.includes(suit)
}

/** Plain / open misère: caller plays alone. Double variants keep the partner. */
export function isSoloMisereSuit(suit) {
  return suit === 'M' || suit === 'OM'
}

export function getBidValue(suit, tricks) {
  if (suit === 'M') return 250
  if (suit === 'DM') return 350
  if (suit === 'OM') return 500
  if (suit === 'DOM') return 1000
  return BID_VALUES[suit]?.[tricks] ?? 0
}

/**
 * Clockwise seat order so deal passes to the next person, usually the opposite team.
 * Two teams of two sit T1a, T2a, T1b, T2b around the table.
 */
export function getDealerSeats(game) {
  if (!game) return []
  if (game.mode === 'individual') {
    return (game.players || []).map((name, i) => ({ name, teamIndex: i, memberIndex: 0 }))
  }
  const members = game.members
  if (!members?.length) {
    return (game.teams || []).map((name, i) => ({ name, teamIndex: i, memberIndex: 0 }))
  }
  const seats = []
  const maxP = Math.max(0, ...members.map((m) => m?.length || 0))
  for (let p = 0; p < maxP; p++) {
    for (let t = 0; t < members.length; t++) {
      const name = members[t]?.[p]
      if (name) seats.push({ name, teamIndex: t, memberIndex: p })
    }
  }
  return seats
}

export function dealerSeatsFromMembers(teamNames, members) {
  const teamCount = teamNames.length
  const perTeam = Math.max(1, ...(members || []).map((m) => m?.length || 0), 0) || PLAYERS_PER_TEAM
  const seats = []
  for (let p = 0; p < perTeam; p++) {
    for (let t = 0; t < teamCount; t++) {
      const teamName = teamNames[t] || `Team ${t + 1}`
      const name = members?.[t]?.[p]?.trim() || (perTeam === 1 ? teamName : `${teamName} ${p + 1}`)
      seats.push({ name, teamIndex: t, teamName: perTeam === 1 ? undefined : teamName })
    }
  }
  return seats
}

export function isTwoHanded(gameOrGroup) {
  if (!gameOrGroup) return false
  if (gameOrGroup.twoHanded) return true
  const members = gameOrGroup.members
  return (
    gameOrGroup.mode === 'team' &&
    Array.isArray(members) &&
    members.length > 0 &&
    members.every((row) => (row?.length || 0) === 1)
  )
}

export function getCurrentDealer(game) {
  const seats = getDealerSeats(game)
  if (!seats.length || game.firstDealerIndex == null) return null
  const idx = (game.firstDealerIndex + (game.rounds?.length || 0)) % seats.length
  const next = seats[(idx + 1) % seats.length]
  return { ...seats[idx], seatIndex: idx, nextName: next?.name }
}

export function getDealerNameForRound(game, roundIndex) {
  const stored = game?.rounds?.[roundIndex]?.dealerName
  if (stored) return stored
  const seats = getDealerSeats(game)
  if (!seats.length) return null
  const start = game.firstDealerIndex ?? 0
  return seats[(start + roundIndex) % seats.length]?.name ?? null
}

export const TARGET_SCORE = 500

const NO_RESULT = Object.freeze({ winner: null, winners: [], losers: [] })

function indicesWhere(scores, predicate) {
  return scores.flatMap((s, i) => (predicate(s) ? [i] : []))
}

/**
 * Decides whether a game is over and who won or lost.
 *
 * Play to 500: any side on 500 or more wins (a partner who scored the same bid wins with them). Failing
 * that, any side on -500 or less loses and the game ends; the best remaining side(s) win. Highest after X
 * hands: the highest unique score once the target number of hands is played, otherwise keep playing.
 * `winner` is always the single index used to mark the game as finished.
 */
export function determineResult(scores, winMode = 'points', roundsPlayed = 0, targetHands = DEFAULT_TARGET_HANDS) {
  if (winMode === 'hands') {
    if (roundsPlayed < targetHands) return NO_RESULT
    const max = Math.max(...scores)
    const leaders = indicesWhere(scores, (s) => s === max)
    if (leaders.length !== 1) return NO_RESULT
    return { winner: leaders[0], winners: leaders, losers: indicesWhere(scores, (s) => s !== max) }
  }
  const reached = indicesWhere(scores, (s) => s >= TARGET_SCORE)
  if (reached.length) {
    const best = Math.max(...reached.map((i) => scores[i]))
    const winner = reached.find((i) => scores[i] === best)
    return { winner, winners: reached, losers: indicesWhere(scores, (s) => s < TARGET_SCORE) }
  }
  const busted = indicesWhere(scores, (s) => s <= -TARGET_SCORE)
  if (busted.length) {
    const remaining = indicesWhere(scores, (s) => s > -TARGET_SCORE)
    if (!remaining.length) return NO_RESULT
    const best = Math.max(...remaining.map((i) => scores[i]))
    const winners = remaining.filter((i) => scores[i] === best)
    return { winner: winners[0], winners, losers: busted }
  }
  return NO_RESULT
}

export function determineWinner(scores, winMode = 'points', roundsPlayed = 0, targetHands = DEFAULT_TARGET_HANDS) {
  return determineResult(scores, winMode, roundsPlayed, targetHands).winner
}

/** Fields to store on a game for a result (cleared when the result is undone). */
export function resultFields(result) {
  if (result.winner == null) return { winner: null, winners: undefined, losers: undefined }
  return { winner: result.winner, winners: result.winners, losers: result.losers }
}

/** The first result reached while replaying the rounds in order, so a game ends where it should have. */
export function resultFromRounds(game, rounds = game.rounds) {
  const sideCount = game.scores?.length || 0
  let totals = new Array(sideCount).fill(0)
  for (let i = 0; i < (rounds?.length || 0); i++) {
    totals = totals.map((s, j) => s + (Number(rounds[i]?.pts?.[j]) || 0))
    const result = determineResult(totals, game.winMode, i + 1, game.targetHands)
    if (result.winner != null) return result
  }
  return NO_RESULT
}

/**
 * Winners and losers of a game, whether or not they were recorded when it ended. Games saved before results
 * were recorded only have `winner`: the winner is credited, plus any partner who also finished on 500 or
 * more, and every other side counts as a loss.
 */
export function getGameResult(game) {
  const sideCount = game?.scores?.length || 0
  if (game?.winner == null) return { ended: false, winners: [], losers: [] }
  let winners = Array.isArray(game.winners) && game.winners.length ? game.winners : null
  if (!winners) {
    const reached = game.winMode === 'hands' ? [] : indicesWhere(game.scores || [], (s) => s >= TARGET_SCORE)
    winners = reached.includes(game.winner) ? reached : [game.winner]
  }
  const losers = Array.isArray(game.losers)
    ? game.losers
    : Array.from({ length: sideCount }, (_, i) => i).filter((i) => !winners.includes(i))
  return { ended: true, winners, losers }
}

function defenderCap(game) {
  return game.winMode === 'hands' ? Infinity : 490
}

/** Generalized N-team scoring. `game.scores` holds each team's current (pre-round) score. */
export function computeTeamRoundResult(game, callerIndex, suit, tricks, tricksWon) {
  const isMisere = isMisereSuit(suit)
  const bidValue = getBidValue(suit, tricks)
  const bidMade = isMisere ? tricksWon === 0 : tricksWon >= tricks
  const teamCount = game.scores.length
  const pts = new Array(teamCount).fill(0)
  const cap = defenderCap(game)

  let callerPts = bidValue
  if (bidMade && !isMisere && bidValue < 250 && tricksWon === 10) callerPts = 250
  pts[callerIndex] = bidMade ? callerPts : -bidValue

  // Defender points capped at 490 each: cannot win by creeping (must bid to reach 500).
  // Normally each other team scores for tricks *they* win. In any misère the calling side
  // is trying to take none, so defenders score 10 for every trick that side wins instead.
  const rawDefenderPts = (isMisere ? tricksWon : 10 - tricksWon) * 10
  for (let i = 0; i < teamCount; i++) {
    if (i === callerIndex) continue
    pts[i] = Number.isFinite(cap) ? Math.min(rawDefenderPts, Math.max(0, cap - game.scores[i])) : rawDefenderPts
  }

  return { bidMade, bidValue, pts }
}

/**
 * Individual (call-a-partner) scoring. For suit/NT bids, the caller and their called partner
 * both score the full bid value (or lose it, together) as if they were a 2-person team, and
 * everyone else defends as a group: whoever actually won the trick doesn't matter, they all
 * score the same 10-points-per-defending-trick, capped at 490 using whichever of them is
 * lowest so they stay in lockstep. Misère/Open Misère is a solo bid - caller plays alone, no
 * partner. Double Misère / Double Open Misère keep the called partner, like a suit bid; the
 * pair must not take a single trick. Defending is reversed for all misère: everyone else
 * scores 10 points for every trick the calling side wins.
 */
export function computeIndividualRoundResult(game, callerIndex, partnerIndex, suit, tricks, tricksWon) {
  const isMisere = isMisereSuit(suit)
  const isSoloMisere = isSoloMisereSuit(suit)
  const bidValue = getBidValue(suit, tricks)
  const bidMade = isMisere ? tricksWon === 0 : tricksWon >= tricks
  const playerCount = game.scores.length
  const pts = new Array(playerCount).fill(0)
  const cap = defenderCap(game)

  let callerPts = bidValue
  if (bidMade && !isMisere && bidValue < 250 && tricksWon === 10) callerPts = 250
  const finalCallerPts = bidMade ? callerPts : -bidValue
  pts[callerIndex] = finalCallerPts
  if (!isSoloMisere) pts[partnerIndex] = finalCallerPts

  const otherIndices = []
  for (let i = 0; i < playerCount; i++) {
    if (i !== callerIndex && i !== partnerIndex) otherIndices.push(i)
  }
  const rawGroupPts = (isMisere ? tricksWon : 10 - tricksWon) * 10
  const minOtherScore = Math.min(...otherIndices.map((i) => game.scores[i]))
  const groupPts = Number.isFinite(cap)
    ? Math.min(rawGroupPts, Math.max(0, cap - minOtherScore))
    : rawGroupPts
  for (const i of otherIndices) pts[i] = groupPts

  return { bidMade, bidValue, pts }
}

function normalizeGroupKey(names) {
  return names.map((n) => n.trim()).sort().join('::')
}

/**
 * For each name in `names`, the index of the same name in `reference`, or null unless the two lists hold exactly
 * the same names in a different order (or the same order, which maps to the identity).
 */
function matchByName(names, reference) {
  if (!Array.isArray(names) || !Array.isArray(reference) || names.length !== reference.length) return null
  const used = new Set()
  const map = []
  for (const name of names) {
    const target = reference.findIndex((r, i) => !used.has(i) && String(r).trim() === String(name).trim())
    if (target < 0) return null
    used.add(target)
    map.push(target)
  }
  return map
}

/**
 * Position of each of a game's sides in the group, matched by name, or null to keep the game's own order.
 * A converted game (it has `modeHistory`) is always kept in its own order: conversion lets the user rename
 * sides freely, so its names say nothing about which team's score is which.
 */
function matchGameToGroup(game, groupNames) {
  if (Array.isArray(game?.modeHistory) && game.modeHistory.length) return null
  return matchByName(gameSideNames(game), groupNames)
}

function gameSideNames(game) {
  return game?.mode === 'individual' ? game.players : game?.teams
}

/** Maps each side of a game to its position in the group, matching by name when a game was saved in another order. */
function sideIndexMap(group, game) {
  const count = game?.scores?.length || 0
  return matchGameToGroup(game, group?.names) ?? Array.from({ length: count }, (_, i) => i)
}

/** Wins and losses per side of a group, derived from its games (nothing separate is stored). */
export function getGroupStats(group, games) {
  const size = group?.names?.length || 0
  const wins = new Array(size).fill(0)
  const losses = new Array(size).fill(0)
  for (const game of games || []) {
    const result = getGameResult(game)
    if (!result.ended) continue
    const map = sideIndexMap(group, game)
    for (const i of result.winners) if (map[i] != null && map[i] < size) wins[map[i]]++
    for (const i of result.losers) if (map[i] != null && map[i] < size) losses[map[i]]++
  }
  return { wins, losses }
}

/** Upgrades a legacy (pre-multiplayer) 2-team game record to the generalized shape. No-op for current-shape games. */
function normalizeGame(game) {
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
    const raw = localStorage.getItem(STORAGE_KEYS.TEAMS)
    const all = raw ? JSON.parse(raw) : []
    return all.map((t) => ({
      ...t,
      names: t.names || [t.team1, t.team2],
      mode: t.mode || 'team',
    }))
  } catch {
    return []
  }
}

export function addGroup(names, mode, members, extra = {}) {
  return upsertGroup(normalizeGroupKey(names), names, mode, members, extra)
}

function upsertGroup(key, names, mode, members, extra = {}) {
  const raw = localStorage.getItem(STORAGE_KEYS.TEAMS)
  const all = raw ? JSON.parse(raw) : []
  const trimmedNames = names.map((n) => n.trim())
  const idx = all.findIndex((t) => t.key === key)
  if (idx >= 0) {
    all[idx] = {
      ...all[idx],
      ...(members ? { members } : {}),
      ...extra,
    }
    localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(all))
    return
  }
  all.push({
    key,
    names: trimmedNames,
    mode,
    ...(members ? { members } : {}),
    ...extra,
    createdAt: Date.now(),
  })
  localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(all))
}

export function updateGroupDisplay(teamKey, { names, members }) {
  const raw = localStorage.getItem(STORAGE_KEYS.TEAMS)
  const all = raw ? JSON.parse(raw) : []
  const idx = all.findIndex((t) => t.key === teamKey)
  if (idx < 0) return
  if (names) {
    all[idx].names = names.map((n, i) => n.trim() || all[idx].names?.[i] || `Team ${i + 1}`)
  }
  if (members) all[idx].members = members
  localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(all))
}

export function renameGroupAndGames(teamKey, { names, members }) {
  const previous = getTeams().find((t) => t.key === teamKey)
  updateGroupDisplay(teamKey, { names, members })
  const trimmed = names.map((n, i) => n.trim() || `Team ${i + 1}`)
  const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
  const all = raw ? JSON.parse(raw) : []
  const next = all.map((g) => {
    if (g.teamKey !== teamKey) return g
    // A game saved with its sides in another order keeps that order: each side gets its own new name.
    const order = matchGameToGroup(g, previous?.names) ?? trimmed.map((_, i) => i)
    const gameNames = order.map((j, i) => trimmed[j] ?? gameSideNames(g)?.[i])
    if (g.mode === 'individual') return { ...g, players: gameNames }
    // A group can hold games converted between team and two-handed, so each game keeps its own member shape.
    if (isTwoHanded(g)) return { ...g, teams: gameNames, members: gameNames.map((n) => [n]) }
    const gameMembers = members ? order.map((j) => members[j]) : undefined
    const fitsTeams = gameMembers?.length === g.teams?.length && gameMembers.every((row) => (row?.length || 0) > 1)
    return { ...g, teams: gameNames, ...(fitsTeams ? { members: gameMembers } : {}) }
  })
  localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(next))
}

export function deleteGroup(teamKey) {
  const teams = getTeams().filter((t) => t.key !== teamKey)
  localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(teams))
  const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
  const all = raw ? JSON.parse(raw) : []
  const remaining = all.filter((g) => g.teamKey !== teamKey)
  localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(remaining))
}

export function getGamesForTeam(teamKey) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
    const all = raw ? JSON.parse(raw) : []
    return all
      .filter((g) => g.teamKey === teamKey)
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
      .map(normalizeGame)
  } catch {
    return []
  }
}

export function getGameById(gameId) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
    const all = raw ? JSON.parse(raw) : []
    return normalizeGame(all.find((g) => g.id === gameId))
  } catch {
    return null
  }
}

export function saveGame(game) {
  const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
  const all = raw ? JSON.parse(raw) : []
  const idx = all.findIndex((g) => g.id === game.id)
  if (idx >= 0) all[idx] = game
  else all.push(game)
  localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(all))
}

export function deleteGame(gameId) {
  const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
  const all = raw ? JSON.parse(raw) : []
  const remaining = all.filter((g) => g.id !== gameId)
  localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(remaining))
}

/** Two-sided team games (2 teams of 2) can become two-handed (1 v 1). Three-team and individual games cannot. */
export function canConvertToTwoHanded(game) {
  return game?.mode === 'team' && !isTwoHanded(game) && game.scores?.length === 2 && game.teams?.length === 2
}

export function canConvertToTeams(game) {
  return game?.mode === 'team' && isTwoHanded(game) && game.scores?.length === 2 && game.teams?.length === 2
}

function lastModeSnapshot(game, from) {
  const history = Array.isArray(game?.modeHistory) ? game.modeHistory : []
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.from === from) return history[i]
  }
  return null
}

const MAX_MODE_HISTORY = 10

/** Appends a snapshot, keeping only the most recent entries (entries alternate kind, so the latest of each is always kept). */
function appendModeHistory(game, snapshot) {
  const history = Array.isArray(game.modeHistory) ? game.modeHistory : []
  return [...history, snapshot].slice(-MAX_MODE_HISTORY)
}

/**
 * Prefill values for the "convert to teams" form. Team names follow the game's current player names, so
 * renames made while in 2 player mode are kept. Member names come from the pre-conversion snapshot when
 * there is one, else default to "<team> 1" / "<team> 2".
 */
export function getTeamConversionDefaults(game) {
  const snap = lastModeSnapshot(game, 'teams')
  const teams = [...game.teams]
  const members = teams.map((team, t) =>
    Array.from({ length: PLAYERS_PER_TEAM }, (_, p) => snap?.members?.[t]?.[p] || `${team} ${p + 1}`)
  )
  return { teams, members }
}

/**
 * Returns a two-handed copy of a 2-team game. Each team becomes one player (the name defaults to the
 * team name). Rounds, scores, winner and dates are carried over untouched: both modes index sides by
 * position, so round `pts`/`callerIndex` already line up. The previous teams/members are kept in
 * `modeHistory` so nothing is lost and the conversion can be reversed.
 */
export function convertGameToTwoHanded(game, playerNames = []) {
  if (!canConvertToTwoHanded(game)) throw new Error('Only a game with two teams can become a two-player game')
  const names = game.teams.map((team, i) => playerNames[i]?.trim() || team)
  const snapshot = {
    at: Date.now(),
    from: 'teams',
    to: 'twoHanded',
    teams: [...game.teams],
    members: game.members ? game.members.map((row) => [...row]) : null,
    firstDealerIndex: game.firstDealerIndex ?? null,
  }
  const converted = {
    ...game,
    twoHanded: true,
    teams: names,
    members: names.map((n) => [n]),
    modeHistory: appendModeHistory(game, snapshot),
  }
  // Team seating is T1a, T2a, T1b, T2b, so a seat's side is seat % 2.
  if (game.firstDealerIndex != null) converted.firstDealerIndex = game.firstDealerIndex % 2
  return converted
}

/** Returns a team-mode copy of a two-handed game; each player becomes a team of two. */
export function convertGameToTeams(game, { teams = [], members = [] } = {}) {
  if (!canConvertToTeams(game)) throw new Error('Only a two-player game can become a team game')
  const defaults = getTeamConversionDefaults(game)
  const names = defaults.teams.map((fallback, i) => teams[i]?.trim() || fallback)
  const rows = names.map((team, t) =>
    Array.from({ length: PLAYERS_PER_TEAM }, (_, p) => members[t]?.[p]?.trim() || defaults.members[t][p] || `${team} ${p + 1}`)
  )
  const snapshot = {
    at: Date.now(),
    from: 'twoHanded',
    to: 'teams',
    teams: [...game.teams],
    members: game.members ? game.members.map((row) => [...row]) : null,
    firstDealerIndex: game.firstDealerIndex ?? null,
  }
  const converted = {
    ...game,
    twoHanded: false,
    teams: names,
    members: rows,
    modeHistory: appendModeHistory(game, snapshot),
  }
  const previous = lastModeSnapshot(game, 'teams')
  if (game.firstDealerIndex != null) {
    const original = previous?.firstDealerIndex
    converted.firstDealerIndex =
      original != null && original % 2 === game.firstDealerIndex % 2 ? original : game.firstDealerIndex
  }
  return converted
}

/** Team game: 2, 4, or 6 players as fixed partners (teamNames.length teams of 2, or 2 solo teams). */
function gameOptions(options = {}) {
  const winMode = options.winMode === 'hands' ? 'hands' : 'points'
  return {
    winMode,
    targetHands: winMode === 'hands' ? Math.max(1, Number(options.targetHands) || DEFAULT_TARGET_HANDS) : undefined,
    firstDealerIndex: options.firstDealerIndex ?? 0,
  }
}

/**
 * Resolves which saved group a new game belongs to. A game carries the key of the group it was started
 * from (so renaming a team does not start a new group); otherwise the key comes from the names typed.
 * When the typed names are the group's names in another order, the game is lined up with the group so
 * side `i` of every game in a group is the same team or player.
 */
function resolveGroup(typedNames, options) {
  const typedKey = normalizeGroupKey(typedNames)
  const groups = getTeams()
  const group = groups.find((t) => t.key === (options.teamKey || typedKey))
  const order = group ? matchByName(group.names, typedNames) : null
  const isReordered = !!order && order.some((typedIndex, i) => typedIndex !== i)
  return { key: group?.key ?? typedKey, order: isReordered ? order : null }
}

function reorder(list, order) {
  return Array.isArray(list) && order ? order.map((i) => list[i]) : list
}

/** Team game: 2, 4, or 6 players as fixed partners (teamNames.length teams of 2, or 2 solo teams). */
export function createTeamGame(teamNames, options = {}) {
  const typed = teamNames.map((n, i) => n.trim() || (options.twoHanded ? `Player ${i + 1}` : `Team ${i + 1}`))
  const { key, order } = resolveGroup(typed, options)
  const names = reorder(typed, order)
  const twoHanded = !!options.twoHanded
  const perTeam = twoHanded ? 1 : PLAYERS_PER_TEAM
  const typedMembers = reorder(options.members, order)
  const members = Array.from({ length: names.length }, (_, t) =>
    Array.from({ length: perTeam }, (_, p) => {
      const raw = typedMembers?.[t]?.[p]?.trim()
      if (twoHanded) return raw || names[t]
      return raw || `${names[t]} ${p + 1}`
    })
  )
  let firstDealerIndex = options.firstDealerIndex
  if (order && firstDealerIndex != null) {
    // Seats run round the table one player per team at a time: seat = playerIndex * teamCount + teamIndex.
    const teamCount = names.length
    const typedTeam = firstDealerIndex % teamCount
    firstDealerIndex = Math.floor(firstDealerIndex / teamCount) * teamCount + order.indexOf(typedTeam)
  }
  upsertGroup(key, names, 'team', members, { twoHanded })
  const game = {
    id: crypto.randomUUID(),
    mode: 'team',
    twoHanded,
    teamKey: key,
    teams: names,
    members,
    scores: names.map(() => 0),
    rounds: [],
    currentRound: null,
    winner: null,
    startedAt: Date.now(),
    ...gameOptions({ ...options, firstDealerIndex }),
  }
  saveGame(game)
  return game
}

/** Individual game: 5 players, no fixed partners - caller calls an ace for a partner each hand. */
export function createIndividualGame(playerNames, options = {}) {
  const typed = playerNames.map((n, i) => n.trim() || `Player ${i + 1}`)
  const { key, order } = resolveGroup(typed, options)
  const names = reorder(typed, order)
  const firstDealerIndex =
    order && options.firstDealerIndex != null ? order.indexOf(options.firstDealerIndex) : options.firstDealerIndex
  upsertGroup(key, names, 'individual')
  const game = {
    id: crypto.randomUUID(),
    mode: 'individual',
    teamKey: key,
    players: names,
    scores: names.map(() => 0),
    rounds: [],
    currentRound: null,
    winner: null,
    startedAt: Date.now(),
    ...gameOptions({ ...options, firstDealerIndex }),
  }
  saveGame(game)
  return game
}

const MIGRATIONS_KEY = '500-scorer-migrations'
const BACKFILL_BACKUP_KEY = '500-scorer-games-backup-before-result-backfill'

function needsResultBackfill(game) {
  return (
    !!game &&
    typeof game === 'object' &&
    game.winner == null &&
    game.winMode !== 'hands' &&
    Array.isArray(game.rounds) &&
    game.rounds.length > 0
  )
}

/**
 * One-time, non-destructive repair for games played before a -500 finish ended the game. Unfinished play-to-500
 * games whose round history crossed 500 or -500 get the result they should have had at that moment. Rounds,
 * scores and names are left exactly as they were; only result fields are added. The untouched original data is
 * copied to a backup key first, and anything unexpected leaves storage alone. Returns how many games changed.
 */
export function backfillGameResults() {
  try {
    const migrations = JSON.parse(localStorage.getItem(MIGRATIONS_KEY) || '{}')
    if (migrations?.resultBackfillV1) return 0
    const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
    if (raw == null) return 0
    const all = JSON.parse(raw)
    if (!Array.isArray(all)) return 0

    let updated = 0
    const next = all.map((game) => {
      try {
        if (!needsResultBackfill(game)) return game
        const normalized = normalizeGame(game)
        const result = resultFromRounds(normalized)
        if (result.winner == null) return game
        updated++
        return { ...normalized, ...resultFields(result), resultBackfilled: true }
      } catch {
        return game
      }
    })

    if (updated > 0) {
      if (localStorage.getItem(BACKFILL_BACKUP_KEY) == null) localStorage.setItem(BACKFILL_BACKUP_KEY, raw)
      localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(next))
    }
    localStorage.setItem(MIGRATIONS_KEY, JSON.stringify({ ...migrations, resultBackfillV1: Date.now() }))
    return updated
  } catch {
    return 0
  }
}
