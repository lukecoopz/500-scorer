/** Switching a two-sided game between teams of two and two-handed (1 v 1). Pure functions. */
import { fillMembers, fillNames, isTwoHanded } from './game-sides'

const MAX_MODE_HISTORY = 10

function hasTwoTeamSides(game) {
  return game?.mode === 'team' && game.scores?.length === 2 && game.teams?.length === 2
}

/** Two-sided team games (2 teams of 2) can become two-handed (1 v 1). Three-team and individual games cannot. */
export function canConvertToTwoHanded(game) {
  return hasTwoTeamSides(game) && !isTwoHanded(game)
}

export function canConvertToTeams(game) {
  return hasTwoTeamSides(game) && isTwoHanded(game)
}

function modeHistory(game) {
  return Array.isArray(game?.modeHistory) ? game.modeHistory : []
}

function lastTeamsSnapshot(game) {
  return modeHistory(game).filter((h) => h?.from === 'teams').pop()
}

/** Records the names being replaced. Keeps the most recent entries only (they alternate kind, so the latest of each is always kept). */
function withSnapshot(game, from, to) {
  const snapshot = {
    at: Date.now(),
    from,
    to,
    teams: [...game.teams],
    members: game.members ? game.members.map((row) => [...row]) : null,
    firstDealerIndex: game.firstDealerIndex ?? null,
  }
  return [...modeHistory(game), snapshot].slice(-MAX_MODE_HISTORY)
}

/**
 * Prefill values for the "convert to teams" form. Team names follow the game's current player names, so
 * renames made while in 2 player mode are kept. Member names come from the pre-conversion snapshot when
 * there is one, else default to "<team> 1" / "<team> 2".
 */
export function getTeamConversionDefaults(game) {
  return { teams: [...game.teams], members: fillMembers(null, lastTeamsSnapshot(game)?.members, game.teams) }
}

/**
 * Returns a two-handed copy of a 2-team game. Each team becomes one player (the name defaults to the
 * team name). Rounds, scores, winner and dates are carried over untouched: both modes index sides by
 * position, so round `pts`/`callerIndex` already line up. The previous teams/members are kept in
 * `modeHistory` so nothing is lost and the conversion can be reversed.
 */
export function convertGameToTwoHanded(game, playerNames = []) {
  if (!canConvertToTwoHanded(game)) throw new Error('Only a game with two teams can become a two-player game')
  const names = fillNames(game.teams.map((_, i) => playerNames[i]), game.teams)
  return {
    ...game,
    twoHanded: true,
    teams: names,
    members: names.map((n) => [n]),
    modeHistory: withSnapshot(game, 'teams', 'twoHanded'),
    // A seat's side is seat % 2 in both modes, so the same side keeps dealing.
    ...(game.firstDealerIndex != null ? { firstDealerIndex: game.firstDealerIndex % 2 } : {}),
  }
}

/** Returns a team-mode copy of a two-handed game; each player becomes a team of two. */
export function convertGameToTeams(game, { teams = [], members = [] } = {}) {
  if (!canConvertToTeams(game)) throw new Error('Only a two-player game can become a team game')
  const defaults = getTeamConversionDefaults(game)
  const names = fillNames(game.teams.map((_, i) => teams[i]), defaults.teams)
  const converted = {
    ...game,
    twoHanded: false,
    teams: names,
    members: fillMembers(members, defaults.members, names),
    modeHistory: withSnapshot(game, 'twoHanded', 'teams'),
  }
  // Give the deal back to the original person when it is still their side's turn.
  const originalDealer = lastTeamsSnapshot(game)?.firstDealerIndex
  if (originalDealer != null && game.firstDealerIndex != null && originalDealer % 2 === game.firstDealerIndex % 2) {
    converted.firstDealerIndex = originalDealer
  }
  return converted
}
