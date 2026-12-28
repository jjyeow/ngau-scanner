/**
 * The points counter: a running record of what was won and lost over a night of play.
 * Kept on the device only, apart from the house rules. Plain functions, so the sums are tested.
 *
 * State: { bet, entries: [{ id, amount, note, at, hand }] } - amount is + for a win, - for a loss;
 * hand is the cards it was added from (if any), so the same hand isn't added twice by mistake.
 */
const STORAGE_KEY = 'ngau.tally.v1'

export const EMPTY_TALLY = { bet: 1, entries: [] }

export function total(tally) {
    return tally.entries.reduce((sum, entry) => sum + entry.amount, 0)
}

export function addEntry(tally, amount, note = '', hand = null, now = Date.now()) {
    // 0 only for a tie, which is kept so the history shows the round was played.
    if (!Number.isFinite(amount) || (amount === 0 && !note.startsWith('Tie'))) return tally
    const entry = { id: `${now}-${tally.entries.length}`, amount, note, at: now, hand }
    return { ...tally, entries: [...tally.entries, entry] }
}

export function removeEntry(tally, id) {
    return { ...tally, entries: tally.entries.filter((entry) => entry.id !== id) }
}

export function undoLast(tally) {
    return { ...tally, entries: tally.entries.slice(0, -1) }
}

export function setBet(tally, bet) {
    const value = Math.round(Number(bet) * 100) / 100
    return value > 0 ? { ...tally, bet: value } : tally
}

/** A hand's cards as one key, the same whatever order they were picked in. */
export const handKey = (cards) => [...cards].sort().join(' ')

/** The entry already added for this hand, if any. */
export function entryForHand(tally, hand) {
    return hand ? tally.entries.find((entry) => entry.hand === hand) : undefined
}

/** "+12", "-3", "0" - with up to 2 decimals for money-style bets like 0.5. */
export function formatPoints(amount) {
    const text = String(Math.round(amount * 100) / 100)
    return amount > 0 ? `+${text}` : text.replace('-', '−')
}

export function loadTally(storage = globalThis.localStorage) {
    try {
        const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || 'null')
        if (!saved || !Array.isArray(saved.entries)) return EMPTY_TALLY
        const entries = saved.entries.filter((entry) => entry && Number.isFinite(entry.amount))
        return { bet: Number(saved.bet) > 0 ? Number(saved.bet) : 1, entries }
    } catch {
        return EMPTY_TALLY
    }
}

export function saveTally(tally, storage = globalThis.localStorage) {
    try {
        storage?.setItem(STORAGE_KEY, JSON.stringify(tally))
    } catch {
        // Storage refused (private browsing): the counter still works until the page closes.
    }
}
