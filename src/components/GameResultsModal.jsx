import { Trophy, X } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { Button } from '@/components/ui/button'
import RoundRow from '@/components/RoundRow'
import { DEFAULT_TARGET_HANDS, TARGET_SCORE, getGameResult, runningTotals } from '@/lib/game-rules'
import { getSideNames } from '@/lib/game-sides'

export default function GameResultsModal({ game, onClose }) {
  const names = getSideNames(game)
  const scores = game.scores
  const result = getGameResult(game)
  const winnerName = result.ended ? result.winners.map((i) => names[i]).join(' & ') : null
  const bustedNames = game.winMode === 'hands' ? [] : result.losers.filter((i) => scores[i] <= -TARGET_SCORE).map((i) => names[i])
  const gridColsClass = names.length <= 2 ? 'grid-cols-2' : 'grid-cols-3'

  return (
    <Dialog.Root open={game.winner != null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0d1117]/85" />
        <Dialog.Content className="fixed left-[50%] top-[50%] z-50 w-full max-w-md max-h-[90vh] translate-x-[-50%] translate-y-[-50%] rounded-xl glass-strong border-white/10 p-6 shadow-lg text-white flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-6 shrink-0">
            <div className="flex items-center gap-2">
              <Trophy className="w-6 h-6 text-app-gold" />
              <Dialog.Title className="text-xl font-bold">{winnerName} Won</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon">
                <X className="w-5 h-5" />
              </Button>
            </Dialog.Close>
          </div>

          {bustedNames.length > 0 && (
            <p className="text-sm text-white/60 -mt-3 mb-4">
              {bustedNames.join(' & ')} reached -{TARGET_SCORE}
            </p>
          )}

          {game.winMode === 'hands' && (
            <p className="text-sm text-white/60 -mt-3 mb-4">
              Best of {game.targetHands || game.rounds?.length || DEFAULT_TARGET_HANDS} hands — highest score wins
            </p>
          )}

          <div className={`grid gap-4 mb-6 shrink-0 ${gridColsClass}`}>
            {names.map((name, i) => (
              <div
                key={i}
                className={`rounded-xl p-4 border text-center ${
                  result.winners.includes(i) ? 'border-app-gold/80 bg-app-gold/10' : 'border-white/10 glass'
                }`}
              >
                <p className="text-sm text-white/70 truncate">{name}</p>
                <p className="text-2xl font-bold">{scores[i]}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-col min-h-0 flex-1">
            <h4 className="text-app-label text-sm font-medium mb-3 shrink-0">
              ROUNDS ({game.rounds?.length || 0})
            </h4>
            <ul className="space-y-2 overflow-y-auto min-h-0 pr-1 -mr-1">
              {runningTotals(game.rounds, names.length).map((totals, i) => (
                <RoundRow key={i} game={game} index={i} totals={totals} verb="·" />
              ))}
            </ul>
          </div>

          <Button className="w-full mt-6 bg-app-green hover:bg-app-green/90 text-white shrink-0" onClick={onClose}>
            Done
          </Button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
