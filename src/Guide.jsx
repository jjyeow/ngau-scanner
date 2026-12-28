import { useEffect } from 'react'
import { isJoker, isRed, label, valueOf } from './cards.js'
import { EXAMPLES, VALUE_CARDS } from './guideExamples.js'
import { evaluateHand } from './ngau.js'
import { POINTS, SPECIAL_INFO, SPECIAL_ORDER, multiplierFor, pointLabel } from './rules.js'

/** A small drawn card. */
function Mini({ code, tone, value }) {
    return (
        <span className="mini-wrap">
            <span className={`mini-card ${isRed(code) ? 'red' : ''} ${isJoker(code) ? 'joker' : ''} ${tone || ''}`}>{label(code)}</span>
            {value !== undefined && <span className="mini-value">{value}</span>}
        </span>
    )
}

function Cards({ codes, tone }) {
    return <span className="mini-row">{codes.map((code) => <Mini key={code} code={code} tone={tone} />)}</span>
}

/** Bottom three and top two side by side, with the sums written under each. */
function Split({ example, result }) {
    return (
        <div className="split">
            <div className="group base">
                <span className="group-label">Bottom 3 · the Ngau</span>
                <Cards codes={example.base} tone="base" />
                <span className="eq">{example.baseSum} ✓</span>
            </div>
            <div className="group points">
                <span className="group-label">Top 2 · your points</span>
                <Cards codes={example.points} tone="points" />
                <span className="eq">{example.pointSum}</span>
            </div>
            <div className="verdict">= {result.name} <b>×{result.multiplier}</b></div>
        </div>
    )
}

/** A special hand: its cards, what makes it special, and what it pays at this table. */
function SpecialExample({ specialKey, rules }) {
    const example = EXAMPLES[specialKey]
    const special = rules.specials[specialKey]
    const result = evaluateHand(example.cards, rules)
    return (
        <div className={`special-card ${special.enabled ? '' : 'off'}`}>
            <div className="special-head">
                <strong>{SPECIAL_INFO[specialKey].label}</strong>
                <span className="pill">{special.enabled ? `×${special.multiplier}` : 'Off at your table'}</span>
            </div>
            <Cards codes={example.cards} />
            <p>{SPECIAL_INFO[specialKey].description}</p>
            {!special.enabled && <p className="muted">With it off, this hand is just {result.name} ×{result.multiplier}.</p>}
        </div>
    )
}

/** Every hand from best to worst, with a bar for what it pays. */
function Ladder({ rules }) {
    const rows = [
        ...SPECIAL_ORDER.filter((key) => rules.specials[key].enabled)
            .map((key) => ({ name: SPECIAL_INFO[key].label, multiplier: rules.specials[key].multiplier, special: true })),
        ...[...POINTS].reverse().map((point) => ({ name: pointLabel(point), multiplier: multiplierFor(point, rules) })),
        { name: 'No Ngau 冇牛', multiplier: 1, none: true },
    ]
    const most = Math.max(...rows.map((row) => row.multiplier))
    return (
        <ol className="ladder">
            {rows.map((row, index) => (
                <li key={row.name} className={row.special ? 'special' : row.none ? 'none' : ''}>
                    <span className="rank">{index + 1}</span>
                    <span className="ladder-name">{row.name}</span>
                    <span className="bar"><span style={{ width: `${(row.multiplier / most) * 100}%` }} /></span>
                    <b>×{row.multiplier}</b>
                </li>
            ))}
        </ol>
    )
}

function Section({ number, title, children }) {
    return (
        <section className="guide-section">
            <h2>{number && <span className="step">{number}</span>}{title}</h2>
            {children}
        </section>
    )
}

export default function Guide({ rules, onClose }) {
    useEffect(() => { window.scrollTo(0, 0) }, [])

    const basic = evaluateHand(EXAMPLES.basic.cards, rules)
    const ngauNgau = evaluateHand(EXAMPLES.ngauNgau.cards, rules)
    const swap = evaluateHand(EXAMPLES.swap.cards, { ...rules, swapThreeAndSix: true })
    const joker = evaluateHand(EXAMPLES.joker.cards, { ...rules, jokersInPlay: true })
    const playerWin = { name: pointLabel(8), multiplier: multiplierFor(8, rules) }
    const bankerWin = { name: pointLabel(10), multiplier: multiplierFor(10, rules) }

    return (
        <div className="guide">
            <div className="guide-top">
                <button className="back" onClick={onClose}>‹ Back</button>
                <h1>How to play Ngau 牛</h1>
            </div>

            <Section title="The idea">
                <p>
                    Everyone gets <b>5 cards</b>. Split them into a <b>bottom 3</b> that add up to 10, 20 or 30
                    (that's your <b>Ngau</b>), and a <b>top 2</b> that give your points. Best hand beats the banker.
                </p>
                <div className="idea">
                    <div><span className="big">5</span>cards</div>
                    <span className="arrow">→</span>
                    <div><span className="big base">3</span>make 10/20/30</div>
                    <span className="arrow">+</span>
                    <div><span className="big points">2</span>give points</div>
                </div>
            </Section>

            <Section number="1" title="What each card is worth">
                <div className="mini-row values">
                    {VALUE_CARDS.map((code) => <Mini key={code} code={code} value={valueOf(code)} />)}
                </div>
                <p className="muted">Ace = 1. Number cards = their number. J, Q and K = 10. Suits don't change the value.</p>
            </Section>

            <Section number="2" title="Find your Ngau (bottom 3)">
                <p>Look for any 3 cards that add up to <b>10, 20 or 30</b>.</p>
                <Cards codes={EXAMPLES.basic.cards} />
                <p className="muted">Here Q + 8 + 2 = 20, so those three are the Ngau.</p>
            </Section>

            <Section number="3" title="Count your points (top 2)">
                <p>Add the other 2 cards. Only the <b>last digit</b> counts.</p>
                <Split example={EXAMPLES.basic} result={basic} />
            </Section>

            <Section title="Ngau Ngau 牛牛 - the best normal hand">
                <p>If the top 2 add up to <b>10 or 20</b>, the last digit is 0. That's Ngau Ngau, worth 10.</p>
                <Split example={EXAMPLES.ngauNgau} result={ngauNgau} />
            </Section>

            <Section title="No Ngau 冇牛">
                <p>If <b>no</b> 3 cards add up to 10, 20 or 30, the hand has no Ngau and scores nothing.</p>
                <Cards codes={EXAMPLES.noNgau.cards} />
                <p className="muted">Try any three: none make 10, 20 or 30.</p>
            </Section>

            <Section title="3 and 6 swap">
                <p>
                    A 3 can count as 6, and a 6 as 3, whichever helps.
                    {' '}<span className="pill small">{rules.swapThreeAndSix ? 'On at your table' : 'Off at your table'}</span>
                </p>
                <Split example={EXAMPLES.swap} result={swap} />
                <p className="muted">Without the swap, no three of these cards make 10, 20 or 30.</p>
            </Section>

            <Section title="Special hands">
                <p>These beat every normal hand, Ngau Ngau included. Strongest first:</p>
                {SPECIAL_ORDER.map((key) => <SpecialExample key={key} specialKey={key} rules={rules} />)}
            </Section>

            <Section title="Jokers 🃏">
                <p>
                    Some tables add the two jokers. A joker is <b>fully wild</b>: it becomes whatever card gives
                    the best hand (never a card you already hold).
                    {' '}<span className="pill small">{rules.jokersInPlay ? 'Played at your table' : 'Not played at your table'}</span>
                </p>
                <Cards codes={EXAMPLES.joker.cards} />
                <p className="muted">
                    Here 🃏 plays as {label(joker.jokerAs.JK1)}, making <b>{joker.name} ×{joker.multiplier}</b>.
                </p>
            </Section>

            <Section title="Best to worst · what each pays">
                <p className="muted">From your house rules - change them in ☰.</p>
                <Ladder rules={rules} />
                <p className="muted">
                    Same hand on both sides? It's a <b>tie</b> - no winner, no loser, the bet goes back.
                </p>
                <p className="muted">
                    <b>Optional:</b> some tables break the tie instead. The <b>highest card</b> wins (K highest,
                    A lowest), and if that's equal too, the suit: ♠ &gt; ♥ &gt; ♣ &gt; ♦.
                </p>
            </Section>

            <Section title="A round against the banker">
                <ol className="round">
                    <li><b>Bet.</b> Each player puts down a bet against the banker 庄家.</li>
                    <li><b>Deal.</b> Everyone, banker too, gets 5 cards.</li>
                    <li><b>Arrange.</b> Everyone makes their best hand.</li>
                    <li><b>Compare.</b> Each player against the banker - the better hand wins.</li>
                    <li><b>Pay.</b> The loser pays the bet × the <b>winner's</b> multiplier.</li>
                </ol>
                <div className="duel">
                    <div className="side win"><small>Player</small><strong>{playerWin.name}</strong></div>
                    <span className="vs">vs</span>
                    <div className="side"><small>Banker</small><strong>{pointLabel(3)}</strong></div>
                </div>
                <p className="muted">Player wins and collects <b>{playerWin.multiplier}×</b> the bet.</p>
                <div className="duel">
                    <div className="side"><small>Player</small><strong>{pointLabel(5)}</strong></div>
                    <span className="vs">vs</span>
                    <div className="side win"><small>Banker</small><strong>{bankerWin.name}</strong></div>
                </div>
                <p className="muted">Banker wins and the player pays <b>{bankerWin.multiplier}×</b> the bet.</p>
            </Section>

            <Section title="Using this app">
                <ul className="howto">
                    <li><b>📷 Scan cards</b> - fan your 5 cards so every top-left corner shows, good light, phone flat above.</li>
                    <li><b>Pick cards</b> - tap cards in by hand, or fix one the camera got wrong. Jokers are picked here.</li>
                    <li><b>The result</b> - grey cards are your Ngau, gold cards are your points.</li>
                    <li><b>☰ House rules</b> - switch specials and jokers on or off, set every multiplier, and <b>Share</b> them as a link.</li>
                    <li><b>New round</b> - clears the hand for the next deal.</li>
                </ul>
            </Section>

            <button className="new-round" onClick={onClose}>Back to my hand</button>
        </div>
    )
}
