/** Bidding, scoring and results. Pure functions: nothing here reads or writes storage. */

// 500 scoring table (Australian rules - Pagat)
export const BID_VALUES = {
  Spades: { 6: 40, 7: 140, 8: 240, 9: 340, 10: 440 },
  Clubs: { 6: 60, 7: 160, 8: 260, 9: 360, 10: 460 },
  Diamonds: { 6: 80, 7: 180, 8: 280, 9: 380, 10: 480 },
  Hearts: { 6: 100, 7: 200, 8: 300, 9: 400, 10: 500 },
  NT: { 6: 120, 7: 220, 8: 320, 9: 420, 10: 520 },
}

/** Solo: the caller plays alone. The double variants keep the partner. */
export const MISERES = {
  M: { label: 'Misère', value: 250, solo: true },
  DM: { label: 'Double Misère', value: 350, solo: false },
  OM: { label: 'Open Misère', value: 500, solo: true },
  DOM: { label: 'Double Open Misère', value: 1000, solo: false },
}

export const TRICK_SUITS = Object.keys(BID_VALUES)
export const ACE_SUITS = TRICK_SUITS.filter((s) => s !== 'NT')
export const TRICK_OPTIONS = [6, 7, 8, 9, 10]
export const TRICKS_PER_ROUND = 10
export const TARGET_SCORE = 500
export const DEFAULT_TARGET_HANDS = 4

const SLAM_VALUE = 250

export function isMisereSuit(suit) {
  return suit in MISERES
}

export function getBidValue(suit, tricks) {
  return MISERES[suit]?.value ?? BID_VALUES[suit]?.[tricks] ?? 0
}

export function formatBid(suit, tricks) {
  return MISERES[suit]?.label ?? `${tricks} ${suit}`
}

/** Call-a-partner games name a partner each hand, except for the solo misères. */
export function needsPartner(game, suit) {
  return game.mode === 'individual' && !MISERES[suit]?.solo
}

/**
 * With more than one defending team, each scores only the tricks it took itself, so the split has to be
 * recorded. In a misère the defenders score from the calling side's tricks, so there is nothing to split.
 */
export function needsDefenderSplit(game, suit, tricksWon) {
  return game.mode === 'team' && game.scores.length > 2 && !isMisereSuit(suit) && tricksWon < TRICKS_PER_ROUND
}

export function bidWouldWin(game, callerIndex, bidValue) {
  return game.winMode !== 'hands' && bidValue > 0 && game.scores[callerIndex] + bidValue >= TARGET_SCORE
}

function indicesWhere(values, predicate) {
  return values.flatMap((v, i) => (predicate(v, i) ? [i] : []))
}

/**
 * Points for the bid in `game.currentRound`, or null while something needed to score it is missing (the
 * called partner, or how the defending teams split their tricks).
 *
 * The calling side scores the bid value or loses it; a called partner gets the same as the caller.
 * Defenders score 10 per trick: their own tricks normally, or in a misère every trick the calling side
 * takes. Fixed teams score separately. In a call-a-partner game the defenders are one group and always
 * score the same, capped by whichever of them is lowest so they stay in step.
 *
 * `defenderTricks` holds tricks per side, by side index (the caller's entry is ignored).
 */
export function computeRoundResult(game, { tricksWon, partnerIndex, defenderTricks }) {
  const { callerIndex, suit, tricks } = game.currentRound
  const hasPartner = needsPartner(game, suit)
  if (hasPartner && partnerIndex == null) return null

  const callingSide = hasPartner ? [callerIndex, partnerIndex] : [callerIndex]
  const defenders = indicesWhere(game.scores, (_, i) => !callingSide.includes(i))
  const isMisere = isMisereSuit(suit)
  const isSplit = needsDefenderSplit(game, suit, tricksWon)
  const defendingTricks = TRICKS_PER_ROUND - tricksWon
  if (isSplit && defenders.reduce((sum, i) => sum + defenderTricks?.[i], 0) !== defendingTricks) return null

  const bidValue = getBidValue(suit, tricks)
  const bidMade = isMisere ? tricksWon === 0 : tricksWon >= tricks
  const madeValue = !isMisere && tricksWon === TRICKS_PER_ROUND ? Math.max(bidValue, SLAM_VALUE) : bidValue

  // Defenders stop just short of the target: a game can only be won by bidding.
  const cap = game.winMode === 'hands' ? Infinity : TARGET_SCORE - 10
  const lowestDefender = Math.min(...defenders.map((i) => game.scores[i]))
  const pts = game.scores.map((score, i) => {
    if (callingSide.includes(i)) return bidMade ? madeValue : -bidValue
    const scoringTricks = isMisere ? tricksWon : isSplit ? defenderTricks[i] : defendingTricks
    const cappedFrom = game.mode === 'individual' ? lowestDefender : score
    return Math.min(scoringTricks * 10, Math.max(0, cap - cappedFrom))
  })

  return { bidMade, bidValue, pts }
}

const NO_RESULT = Object.freeze({ winner: null, winners: [], losers: [] })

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

/** Fields to store on a game for a result (cleared when the result is undone). */
export function resultFields(result) {
  if (result.winner == null) return { winner: null, winners: undefined, losers: undefined }
  return { winner: result.winner, winners: result.winners, losers: result.losers }
}

/** Every side's total after each round. */
export function runningTotals(rounds, sideCount) {
  let totals = new Array(sideCount).fill(0)
  return (rounds || []).map((r) => (totals = totals.map((s, i) => s + (Number(r?.pts?.[i]) || 0))))
}

/** The first result reached while replaying the rounds in order, so a game ends where it should have. */
export function resultFromRounds(game, rounds = game.rounds) {
  for (const [i, totals] of runningTotals(rounds, game.scores?.length || 0).entries()) {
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
  if (game?.winner == null) return { ended: false, winners: [], losers: [] }
  const scores = game.scores || []
  let winners = Array.isArray(game.winners) && game.winners.length ? game.winners : null
  if (!winners) {
    const reached = game.winMode === 'hands' ? [] : indicesWhere(scores, (s) => s >= TARGET_SCORE)
    winners = reached.includes(game.winner) ? reached : [game.winner]
  }
  const losers = Array.isArray(game.losers) ? game.losers : indicesWhere(scores, (_, i) => !winners.includes(i))
  return { ended: true, winners, losers }
}
