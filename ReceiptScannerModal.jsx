import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileImage,
  Loader2,
  QrCode,
  ScanLine,
  Upload,
  Video,
  VideoOff,
  X,
} from 'lucide-react'
import { recognize } from 'tesseract.js'
import { api } from '../api/client'
import {
  createCameraBarcodeReader,
  formatBarcodeName,
  parseBarcodePayload,
  scanBarcodeFromImageUrl,
} from '../utils/barcodeScanner'
import { AlertBanner } from './AlertBanner'
import { formatInr } from '../utils/formatters'

const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
const ACCEPTED_EXTS = ['.jpg', '.jpeg', '.png', '.webp']

function ConfidenceBadge({ level }) {
  const map = {
    high: { label: 'High', cls: 'rcp-conf-high' },
    medium: { label: 'Medium', cls: 'rcp-conf-medium' },
    low: { label: 'Unclear / Low', cls: 'rcp-conf-low' },
    missing: { label: 'Not Found', cls: 'rcp-conf-missing' },
  }
  const meta = map[level] || map.missing
  return <span className={`rcp-conf-badge ${meta.cls}`}>{meta.label}</span>
}

export function ReceiptScannerModal({ open, onClose, kind, categories, currentUser, onApply }) {
  const [previewUrl, setPreviewUrl] = useState('')
  const [scanning, setScanning] = useState(false)
  const [ocrProgress, setOcrProgress] = useState(0)
  const [ocrStatus, setOcrStatus] = useState('')
  const [error, setError] = useState('')
  const [scanResult, setScanResult] = useState(null)
  const [barcodeResult, setBarcodeResult] = useState(null)
  const [showRawText, setShowRawText] = useState(false)
  const [draft, setDraft] = useState(null)

  // Live device camera QR/barcode scanning state
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const videoRef = useRef(null)
  const cameraReaderRef = useRef(null)

  const fileInputRef = useRef(null)
  const cameraInputRef = useRef(null)

  const stopCamera = useCallback(() => {
    if (cameraReaderRef.current) {
      try {
        cameraReaderRef.current.reset()
      } catch {
        // ignore cleanup errors
      }
      cameraReaderRef.current = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => {
    return () => {
      stopCamera()
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl, stopCamera])

  if (!open) return null

  function resetScanner() {
    stopCamera()
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl('')
    setScanning(false)
    setOcrProgress(0)
    setOcrStatus('')
    setError('')
    setCameraError('')
    setScanResult(null)
    setBarcodeResult(null)
    setDraft(null)
    setShowRawText(false)
  }

  // Take the current camera frame as the receipt proof photo
  function captureFrame(knownBarcode) {
    const video = videoRef.current
    if (!video || !video.videoWidth) {
      setCameraError('Camera is not ready yet. Please try again.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    stopCamera()
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not capture the photo. Please try again.')
          return
        }
        processFile(new File([blob], `receipt-${Date.now()}.jpg`, { type: 'image/jpeg' }), knownBarcode)
      },
      'image/jpeg',
      0.92,
    )
  }

  async function startLiveCameraScan() {
    setCameraError('')
    setError('')
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera access is not supported in this browser. Use "Capture Photo" or "Upload Receipt" instead.')
      return
    }

    setCameraActive(true)
    const reader = createCameraBarcodeReader()
    cameraReaderRef.current = reader
    let handled = false

    try {
      const devices = await reader.listVideoInputDevices()
      const rear = devices.find((d) => /back|rear|environment/i.test(d.label))
      const deviceId = rear ? rear.deviceId : devices[0]?.deviceId

      await reader.decodeFromVideoDevice(deviceId || null, videoRef.current, (result) => {
        if (!result || handled) return
        const rawText = (result.getText() || '').trim()
        if (!rawText) return
        handled = true
        const formatName = formatBarcodeName(result.getBarcodeFormat())
        captureFrame({
          found: true,
          format: formatName,
          rawText,
          parsed: parseBarcodePayload(rawText, formatName),
        })
      })
    } catch (err) {
      setCameraError(err?.message || 'Could not access device camera for live QR/barcode scanning.')
      stopCamera()
    }
  }

  async function processFile(file, knownBarcode) {
    if (!file) return
    stopCamera()
    const lowerName = (file.name || '').toLowerCase()
    const validType =
      ACCEPTED_TYPES.includes((file.type || '').toLowerCase()) ||
      ACCEPTED_EXTS.some((ext) => lowerName.endsWith(ext))

    if (!validType) {
      setError('Unsupported file format. Please select a JPG, JPEG, PNG, or WEBP receipt image.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Receipt image exceeds 10 MB limit.')
      return
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl)
    const objUrl = URL.createObjectURL(file)
    setPreviewUrl(objUrl)
    setError('')
    setCameraError('')
    setScanning(true)
    setOcrProgress(5)
    setOcrStatus('Scanning QR/barcodes & extracting receipt text...')
    setScanResult(null)
    setBarcodeResult(null)
    setDraft(null)

    try {
      // 1. QR / Barcode detection via ZXing (skipped if the live camera already read it)
      const qrPromise = knownBarcode
        ? Promise.resolve(knownBarcode)
        : scanBarcodeFromImageUrl(objUrl).catch(() => ({
            found: false,
            message: 'No valid QR code or barcode was detected in this image.',
          }))

      // 2. Run OCR separately via Tesseract.js
      let extractedText = ''
      try {
        const res = await recognize(file, 'eng', {
          logger: (m) => {
            if (m.status === 'recognizing text' && typeof m.progress === 'number') {
              setOcrProgress(Math.max(10, Math.round(m.progress * 85)))
              setOcrStatus(`Extracting receipt text (${Math.round(m.progress * 100)}%)...`)
            }
          },
        })
        extractedText = res?.data?.text || ''
      } catch {
        extractedText = ''
      }

      const qrRes = await qrPromise
      setBarcodeResult(qrRes)

      setOcrProgress(92)
      setOcrStatus('Analyzing OCR fields & checking duplicates...')

      const formData = new FormData()
      formData.append('file', file)
      formData.append('expense_kind', kind)
      formData.append('ocr_text', extractedText)

      const data = await api.scanExpenseReceipt(formData)
      setScanResult(data)

      const ext = data.extracted || {}
      const code = qrRes.parsed || {}
      const empName =
        currentUser?.full_name ||
        data.employee?.full_name ||
        currentUser?.username ||
        ''

      // Barcode / QR values are used first, OCR fills the rest
      setDraft({
        receipt_id: data.receipt_id,
        date: ext.date || '',
        time: ext.time || '',
        expense_category: ext.expense_category || categories[0],
        merchant_name: ext.merchant_name || code.merchant_name || '',
        description: ext.description || code.note || '',
        amount_inr: String(code.amount_inr ?? ext.amount_inr ?? ''),
        fuel_liters: ext.fuel_liters ? String(ext.fuel_liters) : '0',
        vehicle_no: ext.vehicle_no || '',
        employee_name: empName,
      })
      setOcrProgress(100)
      setOcrStatus('Scan complete — verify QR/barcode and OCR fields below.')
    } catch (err) {
      setError(err.message || 'Failed to scan receipt.')
    } finally {
      setScanning(false)
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // allows choosing the same file again
    processFile(file)
  }

  function handleConfirmApply(e) {
    e.preventDefault()
    if (!draft) return
    onApply({
      ...draft,
      barcode_raw: barcodeResult?.found ? barcodeResult.rawText : '',
      barcode_format: barcodeResult?.found ? barcodeResult.format : '',
      available_balance_inr: scanResult?.balance?.available_balance_inr,
    })
    resetScanner()
    onClose()
  }

  function closeModal() {
    resetScanner()
    onClose()
  }

  const conf = scanResult?.confidence || {}
  const employees = scanResult?.employee?.available_employees || []
  const balance = scanResult?.balance

  return (
    <div className="modal-backdrop" onClick={closeModal}>
      <div className="modal-card rcp-modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <h3 className="card-title">
            <ScanLine size={18} color="#48A0FF" />
            AI Receipt Scanner (OCR + QR / Barcode)
          </h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={closeModal} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {error && <AlertBanner type="error" message={error} onClose={() => setError('')} />}
          {cameraError && <AlertBanner type="error" message={cameraError} onClose={() => setCameraError('')} />}

          {/* Upload / Capture / Live Camera Bar */}
          <div className="rcp-upload-bar">
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <button type="button" className="btn btn-primary" disabled={scanning} onClick={() => fileInputRef.current?.click()}>
              <Upload size={15} /> Upload Receipt (JPG / PNG / WEBP)
            </button>
            <button type="button" className="btn btn-secondary" disabled={scanning} onClick={() => cameraInputRef.current?.click()}>
              <Camera size={15} /> Capture Photo
            </button>
            {!cameraActive ? (
              <button type="button" className="btn btn-secondary" disabled={scanning} onClick={startLiveCameraScan}>
                <Video size={15} /> Live Camera QR / Barcode Scan
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary" onClick={() => captureFrame()}>
                  <Camera size={15} /> Take Receipt Photo
                </button>
                <button type="button" className="btn btn-danger" onClick={stopCamera}>
                  <VideoOff size={15} /> Stop Camera
                </button>
              </>
            )}
            {(scanResult || barcodeResult) && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={resetScanner}>
                Reset
              </button>
            )}
          </div>

          {/* Live Camera Video Preview */}
          {cameraActive && (
            <div className="rcp-camera-box">
              <div className="rcp-pane-title">
                <span>Live Camera — Keep the whole receipt in view</span>
                <span className="badge">ZXing Live Decoder</span>
              </div>
              <video ref={videoRef} className="rcp-camera-video" muted playsInline />
            </div>
          )}

          {scanning && (
            <div className="rcp-progress-box">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px' }}>
                <Loader2 size={16} className="rcp-spin" color="#48A0FF" />
                <span>{ocrStatus}</span>
              </div>
              <div className="rcp-progress-track">
                <div className="rcp-progress-fill" style={{ width: `${ocrProgress}%` }} />
              </div>
            </div>
          )}

          {/* QR / Barcode Result Card */}
          {barcodeResult && (
            <div className={`rcp-qr-panel ${barcodeResult.found ? 'found' : 'missing'}`}>
              <div className="rcp-qr-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <QrCode size={17} color={barcodeResult.found ? '#7DE2C2' : '#F5D889'} />
                  <strong>QR Code &amp; Barcode Scan Result</strong>
                  {barcodeResult.found ? (
                    <span className="rcp-conf-badge rcp-conf-high">{barcodeResult.format}</span>
                  ) : (
                    <span className="rcp-conf-badge rcp-conf-missing">Not Detected</span>
                  )}
                </div>
              </div>

              {barcodeResult.found ? (
                <div className="rcp-qr-body">
                  <div className="rcp-qr-raw">
                    <span style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>Decoded Data:</span>
                    <code>{barcodeResult.rawText}</code>
                  </div>
                  {barcodeResult.parsed?.kind === 'upi' && (
                    <div className="rcp-qr-meta">
                      {barcodeResult.parsed.merchant_name && (
                        <span className="badge">Payee: {barcodeResult.parsed.merchant_name}</span>
                      )}
                      {barcodeResult.parsed.upi_id && (
                        <span className="badge">UPI: {barcodeResult.parsed.upi_id}</span>
                      )}
                      {barcodeResult.parsed.amount_inr != null && (
                        <span className="badge">Amount: {formatInr(barcodeResult.parsed.amount_inr)}</span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  {barcodeResult.message}
                </div>
              )}
            </div>
          )}

          {!previewUrl && !scanning && !cameraActive && (
            <div className="empty-state rcp-drop-hint">
              <FileImage size={28} color="#48A0FF" />
              <div>
                Upload or capture a receipt image to run <strong>OCR text extraction</strong> and{' '}
                <strong>QR/barcode decoding</strong>, or use <strong>Live Camera Scan</strong>.
              </div>
            </div>
          )}

          {/* Side-by-side Preview + Editable Verification Screen */}
          {previewUrl && (
            <div className="rcp-verify-grid">
              <div className="rcp-preview-pane">
                <div className="rcp-pane-title">Uploaded Receipt Preview</div>
                <div className="rcp-image-frame">
                  <img src={previewUrl} alt="Uploaded receipt preview" className="rcp-preview-img" />
                </div>
                {scanResult && (
                  <div style={{ marginTop: '10px' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowRawText((s) => !s)}>
                      {showRawText ? 'Hide OCR Text' : 'View Extracted OCR Text'}
                    </button>
                    {showRawText && (
                      <pre className="rcp-raw-text">{scanResult.raw_text || '(No text extracted)'}</pre>
                    )}
                  </div>
                )}
              </div>

              {draft && (
                <form className="rcp-fields-pane" onSubmit={handleConfirmApply}>
                  <div className="rcp-pane-title">
                    Verify OCR Extracted Information
                    <span className="badge">OCR: {scanResult?.ocr_engine}</span>
                  </div>

                  {balance && (
                    <div className="rcp-balance-strip">
                      <div>
                        <span className="rcp-balance-label">Available Balance (From Financial Records)</span>
                        <strong className="tabular">{formatInr(balance.available_balance_inr)}</strong>
                      </div>
                      <span className="rcp-balance-meta">
                        Rev {formatInr(balance.total_revenue_inr)} − Exp {formatInr(balance.total_expenses_inr)}
                      </span>
                    </div>
                  )}

                  {scanResult?.duplicates?.length > 0 && (
                    <div className="alert alert-error" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                        <AlertTriangle size={15} /> Potential Duplicate Receipt Detected
                      </div>
                      {scanResult.duplicates.map((dup, idx) => (
                        <div key={idx} style={{ fontSize: '12px' }}>
                          • {dup.reason} ({dup.expense_id || dup.expense_table}, Date: {dup.date}, ₹{dup.amount_inr})
                        </div>
                      ))}
                    </div>
                  )}

                  {scanResult?.warnings?.length > 0 && (
                    <div className="alert alert-info" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '3px' }}>
                      {scanResult.warnings.map((w, idx) => (
                        <div key={idx} style={{ fontSize: '12.5px' }}>
                          ⚠ {w}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="form-grid">
                    <div className={`field ${conf.date === 'missing' ? 'rcp-field-warn' : 'rcp-field-ok'}`}>
                      <label>
                        Expense Date * <ConfidenceBadge level={conf.date} />
                      </label>
                      <input
                        type="date"
                        required
                        value={draft.date}
                        onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                      />
                    </div>

                    <div className="field">
                      <label>
                        Expense Time (If Printed) <ConfidenceBadge level={conf.time} />
                      </label>
                      <input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
                    </div>

                    <div className={`field ${conf.amount_inr === 'low' || conf.amount_inr === 'missing' ? 'rcp-field-warn' : 'rcp-field-ok'}`}>
                      <label>
                        Total Amount (INR) * <ConfidenceBadge level={conf.amount_inr} />
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={draft.amount_inr}
                        onChange={(e) => setDraft({ ...draft, amount_inr: e.target.value })}
                      />
                    </div>

                    {kind !== 'general' && (
                      <div className="field rcp-field-ok">
                        <label>
                          Expense Category * <ConfidenceBadge level={conf.expense_category} />
                        </label>
                        <select
                          value={draft.expense_category}
                          onChange={(e) => setDraft({ ...draft, expense_category: e.target.value })}
                        >
                          {categories.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className={`field ${conf.merchant_name === 'missing' ? 'rcp-field-warn' : 'rcp-field-ok'}`}>
                      <label>
                        Merchant / Shop Name <ConfidenceBadge level={conf.merchant_name} />
                      </label>
                      <input
                        value={draft.merchant_name}
                        placeholder="Enter shop/vendor if missing"
                        onChange={(e) => setDraft({ ...draft, merchant_name: e.target.value })}
                      />
                    </div>

                    <div className="field">
                      <label>Employee Name (Logged-in / Manual)</label>
                      {employees.length > 0 ? (
                        <select
                          value={draft.employee_name}
                          onChange={(e) => setDraft({ ...draft, employee_name: e.target.value })}
                        >
                          {!employees.some((emp) => emp.full_name === draft.employee_name) && draft.employee_name && (
                            <option value={draft.employee_name}>{draft.employee_name}</option>
                          )}
                          {employees.map((emp) => (
                            <option key={emp.username} value={emp.full_name}>
                              {emp.full_name} ({emp.username})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={draft.employee_name}
                          onChange={(e) => setDraft({ ...draft, employee_name: e.target.value })}
                        />
                      )}
                    </div>

                    {kind === 'site_transport' && (
                      <>
                        <div className="field">
                          <label>Fuel Liters (If Fuel Bill)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={draft.fuel_liters}
                            onChange={(e) => setDraft({ ...draft, fuel_liters: e.target.value })}
                          />
                        </div>
                        <div className="field">
                          <label>Vehicle No (If Detected)</label>
                          <input
                            value={draft.vehicle_no}
                            onChange={(e) => setDraft({ ...draft, vehicle_no: e.target.value.toUpperCase() })}
                          />
                        </div>
                      </>
                    )}

                    <div className="field span-2">
                      <label>Expense Description</label>
                      <input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
                    </div>
                  </div>

                  <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn-secondary" onClick={closeModal}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                      <CheckCircle2 size={15} /> Confirm &amp; Populate Expense Form
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
