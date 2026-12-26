import { Spade, Club, Diamond, Heart } from 'lucide-react'
import { isMisereSuit } from './game-rules'

const SUIT_ICONS = { Spades: Spade, Clubs: Club, Diamonds: Diamond, Hearts: Heart }

const SIZES = {
  xs: { icon: 'w-3.5 h-3.5', text: 'text-[11px]' },
  sm: { icon: 'w-4 h-4 inline-block align-middle', text: 'text-sm' },
  md: { icon: 'w-5 h-5', text: 'inline-flex items-center justify-center min-w-5 h-5' },
}

/** Suit symbol, or the short name for No Trumps and the misères. */
export function SuitIcon({ suit, size = 'sm' }) {
  const Icon = SUIT_ICONS[suit]
  if (Icon) {
    const isRed = suit === 'Diamonds' || suit === 'Hearts'
    return <Icon className={`${SIZES[size].icon} ${isRed ? 'text-app-pink' : ''}`} />
  }
  return (
    <span className={`font-medium ${SIZES[size].text} ${isMisereSuit(suit) ? 'text-app-purple' : 'text-app-gold'}`}>{suit}</span>
  )
}

/** Renders the bid part of a round (e.g. "8" + Hearts icon, or "M" for Misère) */
export function RoundBidDisplay({ tricks, suit }) {
  return (
    <span className="inline-flex items-center gap-1">
      {!isMisereSuit(suit) && <>{tricks} </>}
      <SuitIcon suit={suit} />
    </span>
  )
}
