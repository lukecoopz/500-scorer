import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Trophy, ArrowLeft, Trash2 } from 'lucide-react'
import { useGame } from '@/lib/game-context'
import {
  DEFAULT_TARGET_HANDS,
  bidWouldWin,
  computeRoundResult,
  formatBid,
  getBidValue,
  isMisereSuit,
  runningTotals,
} from '@/lib/game-rules'
import { getCurrentDealer, getSideNames } from '@/lib/game-sides'
import { SuitIcon } from '@/lib/suit-icons'
import ActionDialog from '@/components/ActionDialog'
import BidForm from '@/components/BidForm'
import ConvertModeDialog from '@/components/ConvertModeDialog'
import EditNamesDialog from '@/components/EditNamesDialog'
import GameResultsModal from '@/components/GameResultsModal'
import RoundRow from '@/components/RoundRow'
import ScoreCards from '@/components/ScoreCards'
import TrickRecorder from '@/components/TrickRecorder'
import { Button } from '@/components/ui/button'

const NO_BID = { callerIndex: null, suit: null, tricks: null }

function CallerCard({ name, bid, isCaller, onClick }) {
  const value = isCaller ? getBidValue(bid.suit, bid.tricks) : 0
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl py-1.5 px-3 border-2 text-left transition-colors ${
        isCaller ? 'border-app-gold/80 bg-app-gold/10' : 'border-white/10 glass hover:bg-white/5'
      }`}
    >
      <span className="text-sm font-medium text-white uppercase truncate block">{name}</span>
      <span className="flex items-center gap-1 text-xs text-app-gold font-medium mt-0.5 min-h-5">
        {value > 0 && <>{!isMisereSuit(bid.suit) && bid.tricks}<SuitIcon suit={bid.suit} size="md" /> · {value}</>}
      </span>
    </button>
  )
}

function WinNotice() {
  return (
    <div className="flex items-center gap-1.5 text-xs font-medium text-app-gold bg-app-gold/10 border border-app-gold/30 rounded-lg px-2.5 py-1.5">
      <Trophy className="w-3.5 h-3.5 shrink-0" />
      Bid wins the game if made!
    </div>
  )
}

export default function GamePage() {
  const { gameId } = useParams()
  const navigate = useNavigate()
  const { currentGame, loadGame, updateGame, setBid, confirmRound, deleteRound, renameSides, convertMode } = useGame()
  const [roundToDelete, setRoundToDelete] = useState(null)
  // The bid being picked. Once confirmed it lives in currentGame.currentRound, and `play` collects how it went.
  const [draftBid, setDraftBid] = useState(NO_BID)
  const [play, setPlay] = useState({})

  useEffect(() => {
    if (gameId && currentGame?.id !== gameId) loadGame(gameId)
  }, [gameId, currentGame?.id, loadGame])

  if (!currentGame || currentGame.id !== gameId) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-4 border-app-border border-t-white rounded-full animate-spin" />
      </div>
    )
  }

  const names = getSideNames(currentGame)
  const gridColsClass = names.length <= 2 ? 'grid-cols-2' : 'grid-cols-3'
  const rounds = currentGame.rounds || []
  const totals = runningTotals(rounds, names.length)
  const dealer = getCurrentDealer(currentGame)
  const isHandsGame = currentGame.winMode === 'hands'
  const targetHands = currentGame.targetHands || DEFAULT_TARGET_HANDS

  const round = currentGame.currentRound
  const bid = round ?? draftBid
  const bidValue = getBidValue(bid.suit, bid.tricks)
  const winNotice = bid.callerIndex != null && bidWouldWin(currentGame, bid.callerIndex, bidValue) && <WinNotice />

  // Until it is changed, assume the caller took exactly what they bid.
  const currentPlay = round && { ...play, tricksWon: play.tricksWon ?? (isMisereSuit(round.suit) ? 0 : round.tricks) }
  const roundResult = round && computeRoundResult(currentGame, currentPlay)

  const goToGamesList = () => navigate(`/teams/${encodeURIComponent(currentGame.teamKey)}/games`)

  const handleSelectCaller = (callerIndex) => {
    setDraftBid((prev) => (prev.callerIndex === callerIndex ? NO_BID : { ...prev, callerIndex }))
  }

  const handleNext = () => {
    setPlay({})
    setBid(draftBid.callerIndex, draftBid.suit, draftBid.tricks ?? 0)
  }

  const handleEditBid = () => {
    setDraftBid({ callerIndex: round.callerIndex, suit: round.suit, tricks: isMisereSuit(round.suit) ? null : round.tricks })
    updateGame({ currentRound: null })
  }

  const handleConfirmRound = () => {
    const { tricksWon, ...details } = currentPlay
    confirmRound(tricksWon, details)
    setDraftBid(NO_BID)
    setPlay({})
  }

  const handleConvert = (target, options) => {
    convertMode(target, options)
    setDraftBid(NO_BID)
  }

  const deleting = rounds[roundToDelete]

  return (
    <>
      <div className="flex flex-col h-[calc(100vh-5.5rem)] min-h-0">
        {/* Fixed top: back button, score cards, Who's Calling */}
        <div className="flex-none space-y-2">
          <div className="mb-1 flex items-center justify-between">
            <Button variant="ghost" size="icon" onClick={goToGamesList} aria-label="Back to games list">
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="flex items-center">
              <ConvertModeDialog game={currentGame} onConvert={handleConvert} />
              <EditNamesDialog
                owner={currentGame}
                ownerLabel="game"
                onSave={({ names: newNames, members }) => renameSides(newNames, members)}
              />
            </div>
          </div>

          <ScoreCards
            game={currentGame}
            pts={roundResult?.pts}
            bid={round ? null : { callerIndex: draftBid.callerIndex, value: bidValue }}
            gridColsClass={gridColsClass}
          />

          {(dealer || isHandsGame) && (
            <p className="text-xs text-white/60 text-center">
              {dealer && (
                <>
                  Dealer: <span className="text-white font-medium">{dealer.name}</span>
                  {dealer.nextName && <> · next {dealer.nextName}</>}
                </>
              )}
              {dealer && isHandsGame && ' · '}
              {isHandsGame && (
                rounds.length < targetHands
                  ? <>Highest after {targetHands} · hand {rounds.length + 1}</>
                  : <>Tiebreak · Hand {rounds.length + 1}</>
              )}
            </p>
          )}

          {currentGame.winner == null && (
            <div>
              <h3 className="text-app-label text-xs font-medium mb-1">WHO'S CALLING?</h3>
              {/* Only once the bid is confirmed do we collapse to one card, so the caller can still be changed. */}
              {round ? (
                <div className="grid grid-cols-1">
                  <CallerCard name={names[round.callerIndex]} bid={round} isCaller onClick={handleEditBid} />
                </div>
              ) : (
                <div className={`grid gap-2 ${gridColsClass}`}>
                  {names.map((name, i) => (
                    <CallerCard
                      key={i}
                      name={name}
                      bid={draftBid}
                      isCaller={draftBid.callerIndex === i}
                      onClick={() => handleSelectCaller(i)}
                    />
                  ))}
                </div>
              )}

              {round ? (
                <TrickRecorder
                  game={currentGame}
                  play={currentPlay}
                  result={roundResult}
                  onChange={(changes) => setPlay((prev) => ({ ...prev, ...changes }))}
                  onEditBid={handleEditBid}
                  onConfirm={handleConfirmRound}
                  winNotice={winNotice}
                />
              ) : (
                draftBid.callerIndex != null && (
                  <BidForm
                    suit={draftBid.suit}
                    tricks={draftBid.tricks}
                    onSelect={(suit, tricks) => setDraftBid((prev) => ({ ...prev, suit, tricks }))}
                    onNext={handleNext}
                    winNotice={winNotice}
                  />
                )
              )}
            </div>
          )}
        </div>

        {/* Round History - scrollable, most recent first */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden mt-2">
          <h3 className="text-app-label text-xs font-medium mb-1.5 shrink-0">
            ROUND HISTORY ({rounds.length})
          </h3>
          <div className="flex-1 min-h-0 overflow-y-auto">
            {rounds.length ? (
              <ul className="space-y-2 pb-2">
                {rounds.map((_, i) => (
                  <RoundRow
                    key={i}
                    game={currentGame}
                    index={i}
                    totals={totals[i]}
                    verb="called"
                    action={
                      <button
                        type="button"
                        onClick={() => setRoundToDelete(i)}
                        className="p-2 rounded-lg text-white/50 hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                        aria-label={`Delete round ${i + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    }
                  />
                )).reverse()}
              </ul>
            ) : (
              <p className="text-white/70 text-sm py-2">No rounds yet.</p>
            )}
          </div>
        </div>
      </div>

      {currentGame.winner != null && <GameResultsModal game={currentGame} onClose={goToGamesList} />}

      <ActionDialog
        open={roundToDelete !== null}
        onClose={() => setRoundToDelete(null)}
        title="Delete this round?"
        description={
          deleting
            ? `Remove R${roundToDelete + 1} ${names[deleting.callerIndex]} called ${formatBid(deleting.suit, deleting.tricks)}? Scores will be updated.`
            : ''
        }
        actionLabel="Delete"
        onAction={() => deleteRound(roundToDelete)}
        destructive
      />
    </>
  )
}
