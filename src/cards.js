/** Card codes are rank + suit: "AS" (Ace of Spades), "10H", "QD", "7C". */
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
export const SUITS = ['S', 'H', 'C', 'D']
export const SUIT_SYMBOL = { S: '♠', H: '♥', C: '♣', D: '♦' }
export const ALL_CARDS = SUITS.flatMap((suit) => RANKS.map((rank) => rank + suit))

// A deck has two jokers. They are fully wild - see evaluateHand - and only ever picked by
// hand: the card reader was trained on the 52 normal cards and never reports one.
export const JOKERS = ['JK1', 'JK2']
export const isJoker = (code) => JOKERS.includes(code)

export const rankOf = (code) => code.slice(0, -1)
export const suitOf = (code) => code.slice(-1)
export const isPicture = (code) => ['J', 'Q', 'K'].includes(rankOf(code))
export const isRed = (code) => ['H', 'D'].includes(suitOf(code))
export const label = (code) => (isJoker(code) ? '🃏' : rankOf(code) + SUIT_SYMBOL[suitOf(code)])

/** Face value for Ngau: A = 1, 2-10 as printed, J/Q/K = 10. */
export function valueOf(code) {
    const rank = rankOf(code)
    if (rank === 'A') return 1
    if (isPicture(code)) return 10
    return Number(rank)
}

/**
 * Turns a model's class name into our code, or null if it isn't a card.
 * Accepts the usual dataset spellings: "AS", "10h", "Ace of Spades", "QD"...
 */
export function normalizeCardName(name) {
    const text = String(name).trim().toUpperCase().replace(/\s+/g, ' ')
    const words = { ACE: 'A', KING: 'K', QUEEN: 'Q', JACK: 'J', TEN: '10' }
    const suits = { SPADES: 'S', SPADE: 'S', HEARTS: 'H', HEART: 'H', CLUBS: 'C', CLUB: 'C', DIAMONDS: 'D', DIAMOND: 'D' }
    const long = text.match(/^(\w+) OF (\w+)$/)
    if (long) {
        const rank = words[long[1]] || long[1]
        const suit = suits[long[2]]
        return suit && RANKS.includes(rank) ? rank + suit : null
    }
    const short = text.replace('1O', '10').match(/^(10|[2-9AJQK])([SHCD])$/)
    return short ? short[1] + short[2] : null
}
