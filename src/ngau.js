import { ALL_CARDS, isJoker, isPicture, rankOf, suitOf, valueOf } from './cards.js'
import { DEFAULT_RULES, RANK_ORDER, SPECIAL_INFO, SPECIAL_ORDER, SUIT_ORDER, multiplierFor } from './rules.js'

/** Values a card may count as: a 3 or 6 can be either when the swap rule is on. */
function valueOptions(code, rules) {
    const value = valueOf(code)
    // The printed value first, so a split shown in the app only swaps when it has to.
    if (rules.swapThreeAndSix && value === 3) return [3, 6]
    if (rules.swapThreeAndSix && value === 6) return [6, 3]
    return [value]
}

/** Every way to pick 3 of the 5 card positions. */
const THREE_OF_FIVE = []
for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (let c = b + 1; c < 5; c++) THREE_OF_FIVE.push([a, b, c])

/** Can these cards add up to a multiple of 10, using any 3/6 choices? */
function canMakeTen(cards, rules) {
    let sums = [0]
    for (const card of cards) sums = sums.flatMap((sum) => valueOptions(card, rules).map((v) => sum + v))
    return sums.some((sum) => sum % 10 === 0)
}

/** Best points (1-10, 10 = Ngau Ngau) the two point cards can make. */
function bestPoints(pair, rules) {
    let best = 0
    for (const a of valueOptions(pair[0], rules))
        for (const b of valueOptions(pair[1], rules)) {
            const points = (a + b) % 10 || 10
            best = Math.max(best, points)
        }
    return best
}

/**
 * Strength as one comparable number: specials above everything, then Ngau Ngau (10)
 * down to Ngau 1, then No Ngau (0).
 */
function strengthOf(special, points) {
    if (special) return 100 + (SPECIAL_ORDER.length - SPECIAL_ORDER.indexOf(special))
    return points
}

/** Highest card for tie-breaks: rank first, then suit. */
export function highCardScore(cards) {
    return Math.max(...cards.map((c) => RANK_ORDER.indexOf(rankOf(c)) * 10 + SUIT_ORDER.indexOf(suitOf(c))))
}

/**
 * Works out the best way to play a 5-card hand.
 * Returns { name, points, special, multiplier, strength, base, pointCards, highCard, jokerAs }.
 * base = the 3 cards making the Ngau, pointCards = the other 2 (both empty for No Ngau / Five Dukes).
 *
 * Jokers are fully wild: each becomes whichever card - any rank, any suit - gives the best
 * hand, as long as that card isn't already in the hand (one deck). jokerAs maps each joker
 * to the card it played as; base and pointCards show the joker itself.
 */
export function evaluateHand(cards, rules = DEFAULT_RULES) {
    if (!Array.isArray(cards) || cards.length !== 5) throw new Error('A hand needs exactly 5 cards')
    if (new Set(cards).size !== 5) throw new Error('A hand cannot have the same card twice')

    const jokers = cards.filter(isJoker)
    if (jokers.length === 0) return { ...evaluateRealHand(cards, rules), jokerAs: {} }

    if (!rules.jokersInPlay) throw new Error('Jokers are not in play')
    const real = cards.filter((card) => !isJoker(card))
    const choices = ALL_CARDS.filter((card) => !real.includes(card))
    let best = null
    const tryAs = (picked) => {
        const hand = evaluateRealHand([...real, ...picked], rules)
        if (best && (hand.strength < best.strength
            || (hand.strength === best.strength && hand.multiplier <= best.multiplier))) return
        const jokerAs = Object.fromEntries(jokers.map((joker, i) => [joker, picked[i]]))
        const back = (card) => jokers[picked.indexOf(card)] ?? card
        best = { ...hand, base: hand.base.map(back), pointCards: hand.pointCards.map(back), jokerAs }
    }
    if (jokers.length === 1) {
        for (const a of choices) tryAs([a])
    } else {
        // Two jokers: every pair of different cards, each pair once.
        for (let i = 0; i < choices.length; i++) for (let j = i + 1; j < choices.length; j++) tryAs([choices[i], choices[j]])
    }
    return best
}

/** Name and payout of a split whose bottom three make Ngau, with `points` from the top two. */
function nameSplit(pointCards, points, rules) {
    const applies = {
        spadeAcePicture: pointCards.includes('AS') && pointCards.some(isPicture),
        bouBou: rankOf(pointCards[0]) === rankOf(pointCards[1]),
    }
    // The strongest special that applies and is switched on, if any.
    const special = SPECIAL_ORDER.find((key) => applies[key] && rules.specials[key]?.enabled) || null
    return special
        ? { name: SPECIAL_INFO[special].label, special, points, multiplier: rules.specials[special].multiplier }
        : { name: points === 10 ? 'Ngau Ngau 牛牛' : `Ngau ${points}`, special: null, points, multiplier: multiplierFor(points, rules) }
}

const total = (values) => values.reduce((sum, v) => sum + v, 0)

/** The 3/6 choices that score best; ties keep the earliest, i.e. the printed values. */
function pickValues(cards, rules, score) {
    let combos = [[]]
    for (const card of cards) combos = combos.flatMap((combo) => valueOptions(card, rules).map((v) => [...combo, v]))
    return combos.reduce((best, combo) => (score(combo) > score(best) ? combo : best))
}

/**
 * Every way to split the hand into a bottom 3 and top 2 - all ten of them - with the sums,
 * so someone learning can see why the best one is best. Working splits come first, best first.
 * Each term is { value, swapped } (swapped = a 3 counted as 6 or a 6 as 3).
 * Jokers count as the card evaluateHand chose for them (pass its jokerAs).
 */
export function allSplits(cards, rules = DEFAULT_RULES, jokerAs = {}) {
    const played = cards.map((card) => jokerAs[card] ?? card)
    const terms = (codes, values) => values.map((value, i) => ({ value, swapped: value !== valueOf(codes[i]) }))
    const splits = THREE_OF_FIVE.map((trio) => {
        const pick = (list, inBase) => list.filter((_, i) => trio.includes(i) === inBase)
        const [base, top] = [pick(played, true), pick(played, false)]
        const baseValues = pickValues(base, rules, (vs) => (total(vs) % 10 === 0 ? 1 : 0))
        const pointValues = pickValues(top, rules, (vs) => total(vs) % 10 || 10)
        const makesNgau = total(baseValues) % 10 === 0
        const points = total(pointValues) % 10 || 10
        const hand = makesNgau
            ? nameSplit(top, points, rules)
            : { name: 'No Ngau 冇牛', special: null, points: 0, multiplier: multiplierFor(0, rules) }
        return {
            ...hand,
            strength: strengthOf(hand.special, hand.points),
            makesNgau,
            base: pick(cards, true),
            pointCards: pick(cards, false),
            baseTerms: terms(base, baseValues),
            baseSum: total(baseValues),
            pointTerms: terms(top, pointValues),
            pointSum: total(pointValues),
        }
    })
    return splits.sort((a, b) => b.strength - a.strength || b.multiplier - a.multiplier)
}

function evaluateRealHand(cards, rules) {
    const highCard = highCardScore(cards)
    const result = (fields) => ({ ...fields, strength: strengthOf(fields.special, fields.points), highCard })

    if (rules.specials.fiveDukes?.enabled && cards.every(isPicture)) {
        const s = rules.specials.fiveDukes
        return result({ name: SPECIAL_INFO.fiveDukes.label, special: 'fiveDukes', points: 10, multiplier: s.multiplier, base: [], pointCards: [...cards] })
    }

    let best = null
    for (const trio of THREE_OF_FIVE) {
        const base = trio.map((i) => cards[i])
        if (!canMakeTen(base, rules)) continue
        const pointCards = cards.filter((_, i) => !trio.includes(i))
        const points = bestPoints(pointCards, rules)

        const candidate = nameSplit(pointCards, points, rules)
        const scored = result({ ...candidate, base, pointCards })
        if (!best || scored.strength > best.strength) best = scored
    }

    return best || result({ name: 'No Ngau 冇牛', special: null, points: 0, multiplier: multiplierFor(0, rules), base: [], pointCards: [] })
}

/** > 0 if hand a beats hand b, < 0 if b wins. Ties go to the higher card. */
export function compareHands(a, b) {
    return a.strength - b.strength || a.highCard - b.highCard
}
