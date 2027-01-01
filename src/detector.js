/**
 * Finds playing cards in a photo with a YOLO model running in the browser (onnxruntime-web).
 * Nothing leaves the phone. The model reads each card's corner (rank + suit), so a fanned
 * hand works as long as the corners show.
 */
import { normalizeCardName } from './cards.js'

const BASE = import.meta.env.BASE_URL
const INPUT_SIZE = 640
const MIN_CONFIDENCE = 0.45
const NMS_IOU = 0.5

/**
 * iPhone and iPad. Every browser there is Safari underneath, and running this model on Safari's
 * WebGPU crashed the page after a few scans ("A problem repeatedly occurred"), so they use the CPU.
 * iPads report themselves as Macs, hence the touch check.
 */
export const isAppleMobile = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/**
 * Android phones. Chrome's WebGPU there is new, and on some phones running the model on the graphics
 * chip while the same chip shows the live camera scrambled the camera picture into white stripes
 * (seen on a friend's phone, Jan 2027). They use the CPU too - slower, but the nano model keeps up.
 */
export const isAndroid = () => /Android/i.test(navigator.userAgent)

// Two builds of the engine; each device downloads only the one it uses.
// - WebGPU: runs the model on the graphics chip, about 8x faster in testing; CPU fallback built in.
// - wasm: CPU only, and a smaller download (about half).
// The engine's .wasm/.mjs are found next to the onnxruntime-web package; Vite serves them in dev
// and bundles them on build, so no wasmPaths is set here.
const useGpu = () => Boolean(navigator.gpu) && !isAppleMobile() && !isAndroid()

/** Phones that read on the CPU (see useGpu). The live scanner paces itself more gently on them. */
export const readsOnCpu = () => !useGpu()
let ort = null

async function loadEngine() {
    ort = useGpu() ? await import('onnxruntime-web/webgpu') : await import('onnxruntime-web/wasm')
    ort.env.wasm.numThreads = 1 // threads need special server headers; one thread is fast enough for the nano model
}

let loading = null

/** The GPU where it is offered and safe (see useGpu), otherwise the CPU. */
async function createSession(url) {
    if (useGpu()) {
        try {
            return await ort.InferenceSession.create(url, { executionProviders: ['webgpu'] })
        } catch {
            // Some phones list WebGPU but can't run this model on it - use the CPU.
        }
    }
    return ort.InferenceSession.create(url, { executionProviders: ['wasm'] })
}

/** Loads the model once. Resolves to { session, codes } or rejects if the model files are missing. */
export function loadDetector() {
    if (!loading) {
        loading = (async () => {
            const classResponse = await fetch(`${BASE}model/classes.json`)
            if (!classResponse.ok) throw new Error('model-missing')
            const classNames = await classResponse.json()
            await loadEngine()
            const session = await createSession(`${BASE}model/cards.onnx`)
            // The first run is slow (the GPU compiles its shaders, the CPU sets up its buffers), so do
            // it now on a blank image, while the page loads, rather than on the player's first scan.
            const blank = new ort.Tensor('float32', new Float32Array(3 * INPUT_SIZE * INPUT_SIZE), [1, 3, INPUT_SIZE, INPUT_SIZE])
            await session.run({ [session.inputNames[0]]: blank })
            return { session, codes: classNames.map(normalizeCardName) }
        })()
        loading.catch(() => { loading = null })
    }
    return loading
}

// One canvas and one input buffer, reused for every read. Making new ones per frame (the live
// camera reads several a second) runs phones out of memory - iPhone Safari in particular frees
// canvases late and reloads the page when it runs out. Reuse is safe: reads run one at a time.
let canvas = null
let context = null
let floats = null

/** Draws the image into a 640x640 square (keeping its shape, grey padding) and returns the tensor. */
function toTensor(image) {
    // An <img>, a <video> frame, or a canvas/ImageBitmap.
    const width = image.naturalWidth || image.videoWidth || image.width
    const height = image.naturalHeight || image.videoHeight || image.height
    const scale = Math.min(INPUT_SIZE / width, INPUT_SIZE / height)
    const drawWidth = Math.round(width * scale)
    const drawHeight = Math.round(height * scale)
    const padX = Math.floor((INPUT_SIZE - drawWidth) / 2)
    const padY = Math.floor((INPUT_SIZE - drawHeight) / 2)

    if (!canvas) {
        canvas = document.createElement('canvas')
        canvas.width = INPUT_SIZE
        canvas.height = INPUT_SIZE
        context = canvas.getContext('2d', { willReadFrequently: true })
        floats = new Float32Array(3 * INPUT_SIZE * INPUT_SIZE)
    }
    context.fillStyle = 'rgb(114,114,114)'
    context.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE)
    context.drawImage(image, padX, padY, drawWidth, drawHeight)

    const { data } = context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE)
    const area = INPUT_SIZE * INPUT_SIZE
    for (let i = 0; i < area; i++) {
        floats[i] = data[i * 4] / 255
        floats[area + i] = data[i * 4 + 1] / 255
        floats[2 * area + i] = data[i * 4 + 2] / 255
    }
    return { tensor: new ort.Tensor('float32', floats, [1, 3, INPUT_SIZE, INPUT_SIZE]), scale, padX, padY }
}

function iou(a, b) {
    const x1 = Math.max(a.x, b.x)
    const y1 = Math.max(a.y, b.y)
    const x2 = Math.min(a.x + a.w, b.x + b.w)
    const y2 = Math.min(a.y + a.h, b.y + b.h)
    const overlap = Math.max(0, x2 - x1) * Math.max(0, y2 - y1)
    return overlap / (a.w * a.h + b.w * b.h - overlap)
}

/**
 * Runs the model on an <img>, a playing <video> (its current frame) or an ImageBitmap.
 * Returns { cards: [{ code, confidence }], boxes: [{ code, confidence, x, y, w, h }] } -
 * boxes are in the original image's pixels, one per corner found; cards has each card once,
 * since a deck holds only one of each (a card showing both corners is still one card).
 */
export function detectCards(image) {
    // One read at a time: the GPU engine fails if a second run starts before the first is done.
    const run = queue.then(() => readCards(image))
    queue = run.catch(() => {})
    return run
}

let queue = Promise.resolve()

async function readCards(image) {
    const { session, codes } = await loadDetector()
    const { tensor, scale, padX, padY } = toTensor(image)
    const output = (await session.run({ [session.inputNames[0]]: tensor }))[session.outputNames[0]]

    // YOLOv8/11 output: [1, 4 + classes, anchors] - cx, cy, w, h then one score per class.
    const [, rows, anchors] = output.dims
    const values = output.data
    const candidates = []
    for (let i = 0; i < anchors; i++) {
        let bestClass = -1
        let bestScore = MIN_CONFIDENCE
        for (let c = 4; c < rows; c++) {
            const score = values[c * anchors + i]
            if (score > bestScore) { bestScore = score; bestClass = c - 4 }
        }
        if (bestClass < 0 || !codes[bestClass]) continue
        const cx = values[i], cy = values[anchors + i], w = values[2 * anchors + i], h = values[3 * anchors + i]
        candidates.push({
            code: codes[bestClass],
            confidence: bestScore,
            x: (cx - w / 2 - padX) / scale,
            y: (cy - h / 2 - padY) / scale,
            w: w / scale,
            h: h / scale,
        })
    }

    // Non-maximum suppression per card: drop overlapping duplicates of the same detection.
    candidates.sort((a, b) => b.confidence - a.confidence)
    const boxes = []
    for (const box of candidates) {
        if (!boxes.some((kept) => kept.code === box.code && iou(kept, box) > NMS_IOU)) boxes.push(box)
    }

    const byCode = new Map()
    for (const box of boxes) if (!byCode.has(box.code)) byCode.set(box.code, box.confidence)
    const cards = [...byCode].map(([code, confidence]) => ({ code, confidence }))
    return { cards, boxes }
}
