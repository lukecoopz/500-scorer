import { Trophy } from 'lucide-react'
import { getCurrentDealer, getSideNames, hasPlayerSides } from '@/lib/game-sides'

function DealerMark() {
  return (
    <span className="text-[10px] font-semibold text-app-gold border border-app-gold/40 rounded px-1 shrink-0">D</span>
  )
}

/** Current scores. `pts` previews the round being recorded; `bid` ({ callerIndex, value }) previews a bid being picked. */
export default function ScoreCards({ game, pts, bid, gridColsClass }) {
  const { scores } = game
  const maxScore = Math.max(...scores)
  const leaderIndex = maxScore > 0 ? scores.indexOf(maxScore) : -1
  const dealer = getCurrentDealer(game)
  const isPlayers = hasPlayerSides(game)

  return (
    <div className={`grid gap-3 ${gridColsClass}`}>
      {getSideNames(game).map((name, i) => {
        const score = scores[i]
        const delta = pts?.[i]
        const showBid = bid?.callerIndex === i && bid.value > 0
        const deltaColor = delta > 0 ? 'text-green-400' : delta < 0 ? 'text-destructive' : 'text-white/60'
        return (
          <div
            key={i}
            className={`rounded-xl p-2.5 border-2 glass text-center ${
              i === leaderIndex ? 'border-app-gold/80 bg-app-gold/10' : 'border-white/10'
            }`}
          >
            <div className="flex justify-center items-center gap-1.5">
              {isPlayers && dealer?.teamIndex === i && <DealerMark />}
              <span className="text-xs text-white/70 uppercase truncate">{name}</span>
              {i === leaderIndex && <Trophy className="w-4 h-4 text-app-gold shrink-0" />}
            </div>
            {!isPlayers && game.members?.[i]?.length > 1 && (
              <p className="text-[10px] text-white/45 truncate flex items-center justify-center gap-x-1 flex-wrap">
                {game.members[i].map((memberName, p) => (
                  <span key={p} className="inline-flex items-center gap-0.5">
                    {p > 0 && <span className="text-white/30">·</span>}
                    {dealer?.teamIndex === i && dealer.memberIndex === p && <DealerMark />}
                    {memberName}
                  </span>
                ))}
              </p>
            )}
            <p className="text-2xl font-bold mt-0.5">{score}</p>
            <p className="text-[11px] leading-tight mt-0.5 min-h-[2.1em] flex flex-wrap items-center justify-center">
              {delta != null ? (
                <span className={deltaColor}>({score + delta})</span>
              ) : showBid ? (
                <>
                  <span className="text-green-400">{score + bid.value} made</span>
                  <span className="text-white/40">&nbsp;/&nbsp;</span>
                  <span className="text-destructive">{score - bid.value} lost</span>
                </>
              ) : null}
            </p>
          </div>
        )
      })}
    </div>
  )
}
