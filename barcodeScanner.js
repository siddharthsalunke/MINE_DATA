import {
  BarcodeFormat,
  BinaryBitmap,
  BrowserMultiFormatReader,
  DecodeHintType,
  GlobalHistogramBinarizer,
  HTMLCanvasElementLuminanceSource,
  HybridBinarizer,
  MultiFormatReader,
} from '@zxing/library'

const SUPPORTED_FORMATS = [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.PDF_417,
]

function buildHints() {
  const hints = new Map()
  hints.set(DecodeHintType.POSSIBLE_FORMATS, SUPPORTED_FORMATS)
  hints.set(DecodeHintType.TRY_HARDER, true)
  return hints
}

export function formatBarcodeName(formatEnum) {
  const names = {
    [BarcodeFormat.QR_CODE]: 'QR Code',
    [BarcodeFormat.CODE_128]: 'Code 128',
    [BarcodeFormat.CODE_39]: 'Code 39',
    [BarcodeFormat.EAN_13]: 'EAN-13',
    [BarcodeFormat.EAN_8]: 'EAN-8',
    [BarcodeFormat.UPC_A]: 'UPC-A',
    [BarcodeFormat.UPC_E]: 'UPC-E',
    [BarcodeFormat.ITF]: 'ITF',
    [BarcodeFormat.CODABAR]: 'Codabar',
    [BarcodeFormat.DATA_MATRIX]: 'Data Matrix',
    [BarcodeFormat.PDF_417]: 'PDF417',
  }
  return names[formatEnum] || String(formatEnum ?? 'Barcode')
}

export function parseBarcodePayload(rawText, formatName) {
  const text = (rawText || '').trim()
  if (!text) return null

  // 1. UPI Payment QR (common on Indian fuel/shop receipts)
  if (text.toLowerCase().startsWith('upi://pay')) {
    try {
      const params = new URL(text).searchParams
      const am = params.get('am')
      const parsedAmount = am && Number(am) > 0 ? Number(am) : null
      return {
        kind: 'upi',
        label: 'UPI Payment QR',
        merchant_name: params.get('pn') || '',
        upi_id: params.get('pa') || '',
        amount_inr: parsedAmount,
        note: params.get('tn') || '',
        raw: text,
        format: formatName,
      }
    } catch {
      // Fall through to generic payload
    }
  }

  // 2. JSON payload (e.g., e-Invoice / digital receipt QR)
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const obj = JSON.parse(text)
      const data = obj.data && typeof obj.data === 'object' ? obj.data : obj
      const amt = Number(data.TotInvVal || data.total || data.amount || 0)
      return {
        kind: 'json',
        label: 'Structured Receipt QR',
        merchant_name: String(data.SellerGstin || data.merchant || data.seller || ''),
        amount_inr: amt > 0 ? amt : null,
        date: String(data.DocDt || data.date || ''),
        raw: text,
        format: formatName,
      }
    } catch {
      // Fall through
    }
  }

  // 3. URL
  if (/^https?:\/\//i.test(text)) {
    return { kind: 'url', label: 'Receipt / Verification URL', url: text, raw: text, format: formatName }
  }

  return { kind: 'text', label: formatName, raw: text, format: formatName }
}

export function decodeFromLuminanceSource(luminanceSource) {
  const reader = new MultiFormatReader()
  // Two binarizers: Hybrid handles uneven light, GlobalHistogram often reads faint 1D bars
  for (const Binarizer of [HybridBinarizer, GlobalHistogramBinarizer]) {
    try {
      const bitmap = new BinaryBitmap(new Binarizer(luminanceSource))
      // Hints MUST be passed here: decode() without them erases earlier hints
      const result = reader.decode(bitmap, buildHints())
      const rawText = (result.getText() || '').trim()
      if (!rawText) continue
      const formatName = formatBarcodeName(result.getBarcodeFormat())
      return {
        found: true,
        format: formatName,
        rawText,
        parsed: parseBarcodePayload(rawText, formatName),
      }
    } catch {
      // Not found with this binarizer, try the next one
    }
  }
  return null
}

function drawRotatedToCanvas(img, maxDim, angleDeg) {
  const srcW = img.naturalWidth || img.width
  const srcH = img.naturalHeight || img.height
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH))
  const w = Math.max(1, Math.round(srcW * scale))
  const h = Math.max(1, Math.round(srcH * scale))
  const pad = 24 // white margin helps tightly cropped codes
  const swap = angleDeg === 90 || angleDeg === 270
  const canvas = document.createElement('canvas')
  canvas.width = (swap ? h : w) + pad * 2
  canvas.height = (swap ? w : h) + pad * 2
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((angleDeg * Math.PI) / 180)
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  return canvas
}

export async function scanBarcodeFromImageUrl(imageUrl) {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = () => reject(new Error('Could not load image for barcode scanning.'))
    img.src = imageUrl
  })

  for (const maxDim of [1600, 900, 2400]) {
    for (const angle of [0, 90, 270, 180]) {
      const canvas = drawRotatedToCanvas(img, maxDim, angle)
      const decoded = decodeFromLuminanceSource(new HTMLCanvasElementLuminanceSource(canvas))
      if (decoded) return decoded
    }
  }

  return { found: false, message: 'No valid QR code or barcode was detected in this image.' }
}

function cameraErrorMessage(err) {
  if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
    return 'Camera permission denied. Allow camera access in your browser settings and try again.'
  }
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
    return 'No camera was found on this device.'
  }
  if (err?.name === 'NotReadableError') {
    return 'Camera is being used by another app. Close that app and try again.'
  }
  return err?.message || 'Could not start the camera.'
}

export function createCameraBarcodeReader() {
  const reader = new BrowserMultiFormatReader(buildHints())
  let stopped = false

  return {
    listVideoInputDevices: () => reader.listVideoInputDevices(),
    async decodeFromVideoDevice(deviceId, video, callback) {
      if (stopped) return
      try {
        await reader.decodeFromVideoDevice(deviceId, video, (result, err) => {
          if (stopped) reader.reset()
          else callback(result, err)
        })
      } catch (err) {
        reader.reset()
        if (!stopped) throw new Error(cameraErrorMessage(err))
      }
      // Stop was pressed while the permission prompt was still open
      if (stopped) reader.reset()
    },
    reset() {
      stopped = true
      reader.reset()
    },
  }
}
