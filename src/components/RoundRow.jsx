import { RoundBidDisplay, SuitIcon } from '@/lib/suit-icons'
import { getDealerNameForRound, getSideNames } from '@/lib/game-sides'

/** One played round: who called what, everyone's total after it, and the points it scored. */
export default function RoundRow({ game, index, totals, verb, action }) {
  const names = getSideNames(game)
  const round = game.rounds[index]
  const partnerName = names[round.partnerIndex]
  const dealerName = getDealerNameForRound(game, index)

  return (
    <li className="flex justify-between items-center p-3 rounded-lg glass gap-2">
      <div className="flex-1 min-w-0">
        <span className="text-sm text-white block">
          R{index + 1} {names[round.callerIndex]}{partnerName ? ` & ${partnerName}` : ''}
          {round.calledAceSuit && <> (<span className="inline-flex items-center align-middle"><SuitIcon suit={round.calledAceSuit} /></span> ace)</>}
          {' '}{verb} <RoundBidDisplay tricks={round.tricks} suit={round.suit} />
        </span>
        <span className="text-xs text-white/60 mt-0.5 block">
          {names.map((n, i) => `${n}: ${totals[i]}`).join(' · ')}
        </span>
        {dealerName && <span className="text-xs text-white/50 mt-0.5 block">Dealer: {dealerName}</span>}
      </div>
      <span className="flex gap-2 text-sm shrink-0 flex-wrap justify-end max-w-[30%]">
        {names.map((_, i) => {
          const pts = round.pts?.[i] ?? 0
          const isCaller = i === round.callerIndex || i === round.partnerIndex
          const color = pts < 0 ? 'text-red-400' : isCaller ? 'text-green-400' : 'text-white/50'
          return <span key={i} className={color}>{pts >= 0 ? '+' : ''}{pts}</span>
        })}
      </span>
      {action}
    </li>
  )
}
