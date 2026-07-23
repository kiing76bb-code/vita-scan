import { useState } from 'react'
import {
  BarcodeIcon,
  CameraIcon,
  IngredientsIcon,
  LeafMark,
  LibraryIcon,
} from './icons'

type Mode = 'camera' | 'barcode' | 'text'

const modes: { id: Mode; label: string; Icon: typeof CameraIcon }[] = [
  { id: 'camera', label: 'Camera', Icon: CameraIcon },
  { id: 'barcode', label: 'Barcode', Icon: BarcodeIcon },
  { id: 'text', label: 'Text', Icon: IngredientsIcon },
]

export default function App() {
  const [mode, setMode] = useState<Mode>('camera')
  const [barcode, setBarcode] = useState('')
  const [ingredients, setIngredients] = useState('')

  return (
    <div className="app-shell">
      <div className="phone">
        <header className="brand">
          <div className="brand-mark">
            <LeafMark size={20} />
          </div>
          <h1>
            Vita<span>-Scan</span>
          </h1>
          <p>Grocery safety for your diet</p>
        </header>

        <div className="status-row">
          <div className="scans-left">5 scans left</div>
          <button type="button" className="sign-out">
            Sign out
          </button>
        </div>

        <nav className="mode-tabs" aria-label="Scan mode">
          {modes.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`mode-tab${mode === id ? ' active' : ''}`}
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
            >
              <Icon size={22} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {mode === 'camera' && (
          <section className="panel" aria-label="Camera scan">
            <p className="panel-label">Scan product label</p>
            <div className="dropzone">
              <div className="icon-well">
                <CameraIcon size={28} />
              </div>
              <p>Tap to open camera or upload a label from your library</p>
            </div>
            <div className="stack">
              <button type="button" className="btn btn-outline">
                <CameraIcon size={18} />
                Open Camera
              </button>
              <button type="button" className="btn btn-outline">
                <LibraryIcon size={18} />
                Upload from Library
              </button>
              <button type="button" className="btn btn-muted">
                Analyze Label
              </button>
            </div>
          </section>
        )}

        {mode === 'barcode' && (
          <section className="panel" aria-label="Barcode lookup">
            <p className="panel-label">Scan or enter barcode</p>
            <div className="stack">
              <button type="button" className="btn btn-outline">
                <CameraIcon size={18} />
                Scan Barcode with Camera
              </button>
              <div className="divider">or type it</div>
              <input
                className="field"
                inputMode="numeric"
                placeholder="e.g. 049000050103"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                aria-label="Barcode number"
              />
              <button type="button" className="btn btn-primary">
                Lookup Product
              </button>
            </div>
          </section>
        )}

        {mode === 'text' && (
          <section className="panel" aria-label="Ingredient text">
            <p className="panel-label">Paste ingredient list</p>
            <div className="stack">
              <textarea
                className="field"
                placeholder="e.g. Water, Sugar, Salt, Sodium Benzoate, Red 40..."
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
                aria-label="Ingredient list"
              />
              <button type="button" className="btn btn-primary">
                Analyze Ingredients
              </button>
            </div>
          </section>
        )}

        <section className="history" aria-label="Scan history">
          <div className="history-head">
            <h2>Scan history</h2>
            <button type="button" className="clear-btn">
              Clear
            </button>
          </div>
          <p className="history-empty">No scan logs tracked yet.</p>
        </section>
      </div>

      <p className="page-note">
        Design refresh for Robert — custom icons + Fraunces / Plus Jakarta Sans.
        UI shell only; wire to your existing scan API when ready.
      </p>
    </div>
  )
}
