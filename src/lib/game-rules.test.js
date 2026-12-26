import { describe, expect, it } from 'vitest'
import { computeRoundResult } from './game-rules'

function game(suit, tricks, overrides = {}) {
  return { mode: 'team', scores: [0, 0, 0], winMode: 'points', currentRound: { callerIndex: 0, suit, tricks }, ...overrides }
}

describe('three-team scoring', () => {
  it('gives each defending team 10 points for only the tricks it won', () => {
    const result = computeRoundResult(game('Hearts', 7), { tricksWon: 7, defenderTricks: [null, 1, 2] })
    expect(result).toEqual({ bidMade: true, bidValue: 200, pts: [200, 10, 20] })
  })

  it('scores the split when the bid is lost, whichever team called', () => {
    const lost = game('Spades', 6, { currentRound: { callerIndex: 1, suit: 'Spades', tricks: 6 } })
    expect(computeRoundResult(lost, { tricksWon: 4, defenderTricks: [6, null, 0] }).pts).toEqual([60, -40, 0])
  })

  it('has no score until the split is known and adds up', () => {
    expect(computeRoundResult(game('Hearts', 7), { tricksWon: 7 })).toBeNull()
    expect(computeRoundResult(game('Hearts', 7), { tricksWon: 7, defenderTricks: [null, 1, 1] })).toBeNull()
  })

  it('needs no split when the caller takes every trick', () => {
    expect(computeRoundResult(game('Hearts', 7), { tricksWon: 10 }).pts).toEqual([250, 0, 0])
  })

  it('caps each defending team separately at 490', () => {
    const close = game('Hearts', 7, { scores: [0, 480, 100] })
    expect(computeRoundResult(close, { tricksWon: 4, defenderTricks: [null, 3, 3] }).pts).toEqual([-200, 10, 30])
  })

  it('gives every defending team 10 per trick the calling side takes in a misère', () => {
    expect(computeRoundResult(game('M', 0), { tricksWon: 2 }).pts).toEqual([-250, 20, 20])
  })
})

describe('other games are scored as before', () => {
  it('gives the only defending team every trick the caller lost', () => {
    expect(computeRoundResult(game('Hearts', 7, { scores: [0, 0] }), { tricksWon: 7 }).pts).toEqual([200, 30])
  })

  it('scores call-a-partner defenders as one group, capped by the lowest of them', () => {
    const five = game('Hearts', 7, { mode: 'individual', scores: [0, 0, 480, 470, 485] })
    expect(computeRoundResult(five, { tricksWon: 7 })).toBeNull()
    expect(computeRoundResult(five, { tricksWon: 7, partnerIndex: 1 }).pts).toEqual([200, 200, 20, 20, 20])
  })

  it('needs no partner for a solo misère, but does for a double misère', () => {
    const solo = game('OM', 0, { mode: 'individual' })
    expect(computeRoundResult(solo, { tricksWon: 0 }).pts).toEqual([500, 0, 0])
    const double = game('DM', 0, { mode: 'individual' })
    expect(computeRoundResult(double, { tricksWon: 0 })).toBeNull()
    expect(computeRoundResult(double, { tricksWon: 0, partnerIndex: 2 }).pts).toEqual([350, 0, 350])
  })
})
