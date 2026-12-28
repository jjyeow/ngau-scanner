/**
 * House rules. Every table plays Ngau a little differently, so these are changed from the
 * ☰ menu in the app and saved on the device. DEFAULT_RULES is what someone gets the
 * first time they open it (and after "Reset to default rules").
 *
 * Only plain data lives in the saved rules - names and descriptions stay in code, so
 * renaming a hand never leaves an old name stuck in somebody's phone.
 */
export const DEFAULT_RULES = {
    // A 3 may be counted as 6 and a 6 as 3, whichever helps the hand.
    swapThreeAndSix: true,

    // Whether the table plays with the two jokers. When it does they are fully wild.
    jokersInPlay: false,

    // Special hands, checked before normal Ngau.
    specials: {
        fiveDukes: { enabled: true, multiplier: 5 },
        spadeAcePicture: { enabled: true, multiplier: 5 },
        bouBou: { enabled: true, multiplier: 3 },
    },

    // Payout for normal hands by points: Ngau 1 to Ngau 9, and 10 = Ngau Ngau.
    // No Ngau always pays x1.
    pointPays: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2, 10: 3 },
}

export const POINTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** Builds a pointPays table: everything at `base`, then from each point upwards at its multiplier. */
function payTable(base, steps) {
    const table = {}
    for (const point of POINTS) {
        table[point] = base
        for (const [from, multiplier] of steps) if (point >= from) table[point] = multiplier
    }
    return table
}

// One-tap starting points for the usual table styles; each point can still be changed after.
export const PAY_PRESETS = [
    { id: 'standard', pays: payTable(1, [[7, 2], [10, 3]]) },
    { id: 'ngauNgauDouble', pays: payTable(1, [[10, 2]]) },
    { id: 'nineUpDouble', pays: payTable(1, [[9, 2]]) },
    { id: 'eightUp', pays: payTable(1, [[8, 2], [10, 3]]) },
]

export function pointLabel(point) {
    return point === 10 ? 'Ngau Ngau 牛牛 (10)' : `Ngau ${point}`
}

// Strongest first. All specials rank above Ngau Ngau.
export const SPECIAL_ORDER = ['fiveDukes', 'spadeAcePicture', 'bouBou']

export const SPECIAL_INFO = {
    fiveDukes: {
        label: 'Five Dukes 五公',
        description: 'All five cards are J, Q or K.',
    },
    spadeAcePicture: {
        label: 'Ace of Spades + Picture 大冬菇',
        description: 'Bottom three make Ngau; top two are the A♠ and a J, Q or K.',
    },
    bouBou: {
        label: 'Bou Bou',
        description: 'Bottom three make Ngau; top two are the same number (e.g. 4 and 4).',
    },
}

export const MULTIPLIER_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

// Optional tie-break, for tables that use one (by default a tie is a draw): the highest card -
// rank first, then suit.
export const RANK_ORDER = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] // weakest -> strongest
export const SUIT_ORDER = ['D', 'C', 'H', 'S'] // weakest -> strongest: ♦ < ♣ < ♥ < ♠

/** Payout for a normal hand by points (10 = Ngau Ngau, 0 = No Ngau). */
export function multiplierFor(points, rules = DEFAULT_RULES) {
    return rules.pointPays[points] ?? 1
}

const STORAGE_KEY = 'ngau.rules.v1'

function cleanMultiplier(value, fallback) {
    const number = Number(value)
    return MULTIPLIER_CHOICES.includes(number) ? number : fallback
}

/**
 * Lays saved rules over the defaults, one field at a time. A rule added in a later
 * version gets its default, and anything unreadable falls back rather than breaking.
 */
export function mergeRules(saved) {
    const base = DEFAULT_RULES
    const rules = {
        swapThreeAndSix: typeof saved?.swapThreeAndSix === 'boolean' ? saved.swapThreeAndSix : base.swapThreeAndSix,
        jokersInPlay: typeof saved?.jokersInPlay === 'boolean' ? saved.jokersInPlay : base.jokersInPlay,
        specials: {},
        pointPays: {},
    }
    for (const key of SPECIAL_ORDER) {
        const savedSpecial = saved?.specials?.[key]
        rules.specials[key] = {
            enabled: typeof savedSpecial?.enabled === 'boolean' ? savedSpecial.enabled : base.specials[key].enabled,
            multiplier: cleanMultiplier(savedSpecial?.multiplier, base.specials[key].multiplier),
        }
    }
    // Saves from the first version had three bands instead of a payout per point.
    const old = saved?.pays
    for (const point of POINTS) {
        const fromOld = old && (point === 10 ? old.ngauNgau : point >= 7 ? old.ngau7to9 : old.ngau1to6)
        rules.pointPays[point] = cleanMultiplier(saved?.pointPays?.[point] ?? fromOld, base.pointPays[point])
    }
    return rules
}

/** This device's rules, or the defaults for someone who has never changed them. */
export function loadRules(storage = globalThis.localStorage) {
    try {
        const text = storage?.getItem(STORAGE_KEY)
        return mergeRules(text ? JSON.parse(text) : null)
    } catch {
        return mergeRules(null)
    }
}

export function saveRules(rules, storage = globalThis.localStorage) {
    try {
        storage?.setItem(STORAGE_KEY, JSON.stringify(rules))
    } catch {
        // Private browsing can refuse storage; the rules still apply until the page closes.
    }
}

export function clearSavedRules(storage = globalThis.localStorage) {
    try {
        storage?.removeItem(STORAGE_KEY)
    } catch {
        // as above
    }
}

// ---------------------------------------------------------------------------
// Sharing by link
// ---------------------------------------------------------------------------
//
// The rules ride in the link's #fragment, which browsers never send to the server -
// so sharing needs no backend and works on any static host. The code is a short
// dotted list of numbers, version first, so old links keep working if the format grows:
//   2 . swap . fiveDukes on, x . spadeAce on, x . bouBou on, x . Ngau 1 ... Ngau Ngau . jokers
// e.g. 2.1.1.5.1.5.1.3.1.1.1.1.1.1.2.2.2.3.0
// Version 1 links (from before jokers) had no last field; they still open, without jokers.

const SHARE_VERSION = 2

export function encodeRules(rules) {
    const bit = (value) => (value ? 1 : 0)
    return [
        SHARE_VERSION,
        bit(rules.swapThreeAndSix),
        ...SPECIAL_ORDER.flatMap((key) => [bit(rules.specials[key].enabled), rules.specials[key].multiplier]),
        ...POINTS.map((point) => rules.pointPays[point]),
        bit(rules.jokersInPlay),
    ].join('.')
}

/** Rules from a shared code, or null if it isn't one this version can read. */
export function decodeRules(code) {
    const parts = String(code || '').split('.').map(Number)
    const version = parts[0]
    const expected = 2 + SPECIAL_ORDER.length * 2 + POINTS.length + (version === 2 ? 1 : 0)
    if (![1, 2].includes(version) || parts.length !== expected || parts.some((n) => !Number.isInteger(n))) return null
    const flag = (n) => (n === 0 || n === 1 ? n === 1 : null)
    if (flag(parts[1]) === null) return null
    const jokersInPlay = version === 2 ? flag(parts[expected - 1]) : false
    if (jokersInPlay === null) return null

    const rules = { swapThreeAndSix: flag(parts[1]), jokersInPlay, specials: {}, pointPays: {} }
    let index = 2
    for (const key of SPECIAL_ORDER) {
        const enabled = flag(parts[index])
        const multiplier = parts[index + 1]
        if (enabled === null || !MULTIPLIER_CHOICES.includes(multiplier)) return null
        rules.specials[key] = { enabled, multiplier }
        index += 2
    }
    for (const point of POINTS) {
        if (!MULTIPLIER_CHOICES.includes(parts[index])) return null
        rules.pointPays[point] = parts[index++]
    }
    return rules
}

export function sameRules(a, b) {
    return encodeRules(a) === encodeRules(b)
}

/**
 * Payouts grouped into bands of points that pay the same, e.g.
 * [{ range: 'Ngau 1-6', multiplier: 1 }, { range: 'Ngau 7-9', multiplier: 2 }, { range: 'Ngau Ngau', multiplier: 3 }].
 */
export function payBands(pointPays) {
    const groups = []
    for (const point of POINTS) {
        const last = groups[groups.length - 1]
        if (last && last.multiplier === pointPays[point]) last.to = point
        else groups.push({ from: point, to: point, multiplier: pointPays[point] })
    }
    return groups.map(({ from, to, multiplier }) => {
        const upTo9 = Math.min(to, 9)
        const plain = from > 9 ? '' : from === upTo9 ? `Ngau ${from}` : `Ngau ${from}-${upTo9}`
        const range = to === 10 ? (plain ? `${plain} & Ngau Ngau` : 'Ngau Ngau') : plain
        return { range, multiplier }
    })
}

/** Payouts as one line of text, e.g. "Ngau 1-6 ×1, Ngau 7-9 ×2, Ngau Ngau ×3". */
export function describePays(pointPays) {
    return payBands(pointPays).map(({ range, multiplier }) => `${range} ×${multiplier}`).join(', ')
}

/**
 * Every payout at this table with the hands that pay it, lowest first, e.g.
 * [{ multiplier: 1, hands: ['No Ngau', 'Ngau 1-6'] }, { multiplier: 2, hands: ['Ngau 7-9'] }, ...].
 * Used when a loss is counted: the loser pays the winner's multiplier, so the player picks it.
 */
export function payoutGroups(rules) {
    const groups = new Map()
    const add = (multiplier, name) => {
        if (!groups.has(multiplier)) groups.set(multiplier, [])
        groups.get(multiplier).push(name)
    }
    add(1, 'No Ngau')
    let run = null
    const closeRun = () => {
        if (!run) return
        add(run.multiplier, run.from === run.to ? `Ngau ${run.from}` : `Ngau ${run.from}-${run.to}`)
        run = null
    }
    for (const point of POINTS.filter((p) => p < 10)) {
        const multiplier = rules.pointPays[point]
        if (run && run.multiplier === multiplier) run.to = point
        else { closeRun(); run = { from: point, to: point, multiplier } }
    }
    closeRun()
    add(rules.pointPays[10], 'Ngau Ngau')
    for (const key of SPECIAL_ORDER) {
        const special = rules.specials[key]
        if (special.enabled) add(special.multiplier, SPECIAL_INFO[key].label)
    }
    return [...groups].sort((a, b) => a[0] - b[0]).map(([multiplier, hands]) => ({ multiplier, hands }))
}
