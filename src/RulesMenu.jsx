import { useState } from 'react'
import { DEFAULT_RULES, MULTIPLIER_CHOICES, PAY_PRESETS, POINTS, SPECIAL_INFO, SPECIAL_ORDER, encodeRules, payBands, pointLabel, sameRules } from './rules.js'

function Multiplier({ value, disabled, onChange }) {
    return (
        <select className="multiplier" value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))}>
            {MULTIPLIER_CHOICES.map((choice) => <option key={choice} value={choice}>×{choice}</option>)}
        </select>
    )
}

function Toggle({ checked, onChange }) {
    return (
        <label className="toggle">
            <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
            <span />
        </label>
    )
}

/** Payouts as one row per band - "Ngau 1-6 ... ×1" - so ranges and multipliers can't run together. */
export function PayBands({ pointPays }) {
    return (
        <span className="pay-bands">
            {payBands(pointPays).map(({ range, multiplier }) => (
                <span key={range} className="pay-band"><span>{range}</span><b>×{multiplier}</b></span>
            ))}
        </span>
    )
}

/** A link that opens the app with these rules offered to whoever taps it. */
export function shareLinkFor(rules) {
    return `${window.location.origin}${window.location.pathname}#rules=${encodeRules(rules)}`
}

/**
 * Phone share sheet where there is one (WhatsApp etc.), else copy to the clipboard, else
 * show the link to copy by hand. The first two need https, so on the Wi-Fi dev server
 * it is the last.
 */
async function shareLink(url) {
    if (navigator.share) {
        try {
            await navigator.share({ title: 'Ngau house rules', text: 'Our Ngau house rules:', url })
            return ''
        } catch (error) {
            if (error?.name === 'AbortError') return ''
        }
    }
    try {
        await navigator.clipboard.writeText(url)
        return 'Link copied - paste it to your friends.'
    } catch {
        window.prompt('Copy this link and send it:', url)
        return ''
    }
}

/** The ☰ menu: house rules, saved on this device as soon as they change. */
export default function RulesMenu({ rules, onChange, onReset, onClose }) {
    const [shareMessage, setShareMessage] = useState('')
    const setSpecial = (key, changes) => onChange({
        ...rules, specials: { ...rules.specials, [key]: { ...rules.specials[key], ...changes } },
    })
    const setPay = (point, multiplier) => onChange({ ...rules, pointPays: { ...rules.pointPays, [point]: multiplier } })
    const samePays = (pays) => POINTS.every((point) => pays[point] === rules.pointPays[point])

    const isDefault = sameRules(rules, DEFAULT_RULES)

    return (
        <div className="menu-backdrop" onClick={onClose}>
            <aside className="menu" onClick={(event) => event.stopPropagation()}>
                <div className="menu-head">
                    <h2>House rules</h2>
                    <button onClick={onClose}>Done</button>
                </div>
                <p className="menu-note">Saved on this phone only. Anyone else opening the app starts with the default rules.</p>
                <button className="share" onClick={async () => setShareMessage(await shareLink(shareLinkFor(rules)))}>
                    Share these rules
                </button>
                {shareMessage && <p className="menu-note">{shareMessage}</p>}

                <h3>Special hands</h3>
                {SPECIAL_ORDER.map((key) => {
                    const special = rules.specials[key]
                    return (
                        <div key={key} className={`rule ${special.enabled ? '' : 'off'}`}>
                            <Toggle checked={special.enabled} onChange={(enabled) => setSpecial(key, { enabled })} />
                            <div className="rule-text">
                                <strong>{SPECIAL_INFO[key].label}</strong>
                                <small>{special.enabled ? SPECIAL_INFO[key].description : 'Not played - counts as a normal hand.'}</small>
                            </div>
                            <Multiplier value={special.multiplier} disabled={!special.enabled}
                                        onChange={(multiplier) => setSpecial(key, { multiplier })} />
                        </div>
                    )
                })}

                <h3>Normal hands</h3>
                <p className="menu-note">Quick set, then change any point below.</p>
                <div className="presets">
                    {PAY_PRESETS.map((preset) => (
                        <button key={preset.id} className={samePays(preset.pays) ? 'on' : ''}
                                onClick={() => onChange({ ...rules, pointPays: { ...preset.pays } })}>
                            <PayBands pointPays={preset.pays} />
                        </button>
                    ))}
                </div>
                {[...POINTS].reverse().map((point) => (
                    <div key={point} className="rule compact">
                        <div className="rule-text"><strong>{pointLabel(point)}</strong></div>
                        <Multiplier value={rules.pointPays[point]} onChange={(multiplier) => setPay(point, multiplier)} />
                    </div>
                ))}
                <div className="rule">
                    <div className="rule-text"><strong>No Ngau 冇牛</strong></div>
                    <span className="fixed">×1</span>
                </div>

                <h3>Cards</h3>
                <div className="rule">
                    <Toggle checked={rules.swapThreeAndSix} onChange={(swapThreeAndSix) => onChange({ ...rules, swapThreeAndSix })} />
                    <div className="rule-text">
                        <strong>3 and 6 swap</strong>
                        <small>A 3 can count as 6 and a 6 as 3, whichever helps.</small>
                    </div>
                </div>
                <div className="rule">
                    <Toggle checked={rules.jokersInPlay} onChange={(jokersInPlay) => onChange({ ...rules, jokersInPlay })} />
                    <div className="rule-text">
                        <strong>Jokers 🃏</strong>
                        <small>{rules.jokersInPlay
                            ? 'Played, fully wild - a joker counts as whatever card helps most. Pick them by hand.'
                            : 'Not played - the deck is the 52 normal cards.'}</small>
                    </div>
                </div>

                <button className="reset" disabled={isDefault}
                        onClick={() => { if (window.confirm('Go back to the default rules?')) onReset() }}>
                    Reset to default rules
                </button>
            </aside>
        </div>
    )
}
