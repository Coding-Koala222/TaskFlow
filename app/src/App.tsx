import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import {
  CATEGORY_LABELS,
  STEP_LABELS,
  STEP_IDEAS,
  STEP_TYPES,
  changeStepTemplate,
  copyExample,
  createChunk,
  createFlow,
  createId,
  createStep,
  createStepFromIdea,
  getChunkProgress,
  getFlowProgress,
  normalizeTaskflow,
  type FlowCategory,
  type FlowChunk,
  type FlowFolder,
  type FlowStep,
  type StepIdea,
  type StepType,
  type Taskflow,
} from './domain/taskflow'
import { flowExamples } from './examples'
import './App.css'
import Swal from 'sweetalert2'

const STORAGE_KEY = 'taskflow-flows-v2'
const TUTORIAL_SEEN_KEY = 'taskflow-tutorial-seen'
const FLOW_QUERY_PARAM = 'flow'
const CHUNK_DRAG_TYPE = 'application/x-taskflow-chunk'
const STEP_DRAG_TYPE = 'application/x-taskflow-step'

type Page = 'flows' | 'examples' | 'editor'
type ImageExportFormat = 'png' | 'jpg'

function getFlowIdFromUrl() {
  return new URLSearchParams(window.location.search).get(FLOW_QUERY_PARAM)
}

function escapeMarkup(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!)
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportFlowJson(flow: Taskflow) {
  downloadBlob(new Blob([JSON.stringify(flow, null, 2)], { type: 'application/json' }), `${sanitizeFileName(flow.title)}.taskflow`)
}

function copyTaskflowWithNewIds(flow: Taskflow): Taskflow {
  return {
    ...flow,
    id: createId(),
    blocks: flow.blocks.map((chunk) => ({
      ...chunk,
      id: createId(),
      steps: chunk.steps.map((step) => ({ ...step, id: createId() })),
    })),
  }
}

function sanitizeFileName(value: string) {
  return value
    .replace(/[<>:"/\\|?*]/g, '-')
    .split('')
    .map((character) => character.charCodeAt(0) <= 31 ? '-' : character)
    .join('')
    .replace(/[. ]+$/g, '')
    .trim() || 'taskflow'
}

function exportFolderZip(folder: FlowFolder, flows: Taskflow[]) {
  const usedNames = new Set<string>()
  const files = Object.fromEntries(flows.map((flow) => {
    const baseName = sanitizeFileName(flow.title)
    let fileName = `${baseName}.taskflow`
    let suffix = 2
    while (usedNames.has(fileName.toLowerCase())) {
      fileName = `${baseName} (${suffix}).taskflow`
      suffix += 1
    }
    usedNames.add(fileName.toLowerCase())
    return [fileName, strToU8(JSON.stringify(flow, null, 2))]
  }))
  const archive = zipSync(files)
  downloadBlob(new Blob([archive], { type: 'application/zip' }), `${sanitizeFileName(folder.name)}.zip`)
}

function exportFlowPdf(flow: Taskflow) {
  const printWindow = window.open('', '_blank')
  if (!printWindow) {
    window.alert('Allow pop-ups to export this flow as a PDF.')
    return
  }

  const chunks = flow.blocks.map((chunk, index) => `
    <section class="chunk">
      <h2>${index + 1}. ${escapeMarkup(chunk.title)}</h2>
      ${chunk.outcome ? `<p class="outcome">${escapeMarkup(chunk.outcome)}</p>` : ''}
      <ol>${chunk.steps.map((step) => `
        <li>
          <strong>${escapeMarkup(step.title)}</strong>
          ${step.details ? `<p>${escapeMarkup(step.details)}</p>` : ''}
          ${step.location ? `<small>Location: ${escapeMarkup(step.location)}</small>` : ''}
          ${step.minutes ? `<small>${step.minutes} min</small>` : ''}
        </li>`).join('')}
      </ol>
    </section>`).join('')

  printWindow.document.write(`<!doctype html>
    <html><head><meta charset="utf-8"><title>${escapeMarkup(flow.title || 'TaskFlow')}</title>
    <style>
      body{font:15px/1.5 Arial,sans-serif;color:#242b33;max-width:780px;margin:40px auto;padding:0 24px}
      h1{font-size:30px;margin-bottom:4px} .meta{color:#5d6872;font-size:13px}
      .goal{margin:24px 0;padding:14px;background:#fff3ad;border:1px solid #333;border-radius:8px}
      .chunk{margin:20px 0;padding:14px 18px;border:1px solid #45415f;border-radius:8px;break-inside:avoid}
      h2{font-size:19px;margin:0 0 5px}.outcome{color:#555}
      li{padding:5px 0}li p{margin:2px 0;color:#555}small{display:block;color:#626b70}
      @media print{body{margin:0 auto;padding:0 12px}.chunk{break-inside:avoid}}
    </style></head><body>
    <p class="meta">${escapeMarkup(CATEGORY_LABELS[flow.category])}</p>
    <h1>${escapeMarkup(flow.title || 'Untitled flow')}</h1>
    ${flow.description ? `<p>${escapeMarkup(flow.description)}</p>` : ''}
    ${flow.goal ? `<div class="goal"><strong>Overall goal</strong><br>${escapeMarkup(flow.goal)}</div>` : ''}
    ${chunks || '<p>No chunks yet.</p>'}
    <script>window.addEventListener('load',()=>{window.focus();window.print()})</script>
    </body></html>`)
  printWindow.document.close()
}

async function exportFlowImage(flow: Taskflow, format: ImageExportFormat) {
  const width = 1000
  const padding = 44
  const wrapLines = (value: string, maxLength: number) => {
    const lines: string[] = []
    let line = ''
    for (const word of value.split(/\s+/).filter(Boolean)) {
      if (line && `${line} ${word}`.length > maxLength) {
        lines.push(line)
        line = word
      } else {
        line = line ? `${line} ${word}` : word
      }
    }
    if (line) lines.push(line)
    return lines
  }
  const flowTitleLines = wrapLines(flow.title || 'Untitled flow', 55)
  const goalLines = wrapLines(`${CATEGORY_LABELS[flow.category]}${flow.goal ? `  ·  ${flow.goal}` : ''}`, 95)
  const descriptionLines = wrapLines(flow.description, 105)
  const stepLines = (step: FlowStep) => ({
    title: wrapLines(`${STEP_LABELS[step.type]}: ${step.title || 'Untitled step'}`, 90),
    details: wrapLines(step.details, 105),
    metadata: wrapLines([step.location, step.minutes ? `${step.minutes} min` : ''].filter(Boolean).join(' · '), 100),
  })
  const chunkHeights = flow.blocks.map((chunk) => {
    const titleLines = wrapLines(chunk.title || 'Untitled chunk', 65).length
    const outcomeLines = wrapLines(chunk.outcome ? `Outcome: ${chunk.outcome}` : '', 105).length
    return 32 + titleLines * 26 + outcomeLines * 19 + chunk.steps.reduce((height, step) => {
      const lines = stepLines(step)
      return height + lines.title.length * 22 + lines.details.length * 18 + lines.metadata.length * 16 + 18
    }, 16)
  })
  const headerHeight = 66 + flowTitleLines.length * 38 + goalLines.length * 22 + descriptionLines.length * 18
  const height = Math.max(480, padding * 2 + headerHeight + chunkHeights.reduce((total, chunkHeight) => total + chunkHeight + 20, 0))
  const palette = ['#dedeff', '#fff0a0', '#c9f4e9', '#ffd9d4', '#c9efff']
  let y = padding
  const text = (lines: string[], x: number, top: number, size: number, lineHeight: number, weight = 400, color = '#242b33') =>
    `<text x="${x}" y="${top}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}">${lines.map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escapeMarkup(line)}</tspan>`).join('')}</text>`
  const contents = [text(flowTitleLines, padding, y + 32, 30, 38, 700)]
  y += 42 + flowTitleLines.length * 38
  contents.push(text(goalLines, padding, y, 14, 22, 400, '#555f68'))
  y += goalLines.length * 22
  if (descriptionLines.length) {
    contents.push(text(descriptionLines, padding, y + 2, 12, 18, 400, '#626b70'))
    y += descriptionLines.length * 18 + 4
  }
  y += 20

  for (const [chunkIndex, chunk] of flow.blocks.entries()) {
    const chunkHeight = chunkHeights[chunkIndex]
    contents.push(`<rect x="${padding}" y="${y}" width="${width - padding * 2}" height="${chunkHeight}" rx="14" fill="${palette[chunkIndex % palette.length]}" stroke="#242b33" stroke-width="2"/>`)
    const chunkTitleLines = wrapLines(`${String(chunkIndex + 1).padStart(2, '0')}  ${chunk.title || 'Untitled chunk'}`, 65)
    contents.push(text(chunkTitleLines, padding + 20, y + 30, 19, 26, 700))
    const outcomeLines = wrapLines(chunk.outcome ? `Outcome: ${chunk.outcome}` : '', 105)
    if (outcomeLines.length) contents.push(text(outcomeLines, padding + 20, y + 30 + chunkTitleLines.length * 26, 12, 19, 400, '#46515a'))
    let stepY = y + 32 + chunkTitleLines.length * 26 + outcomeLines.length * 19 + 8
    for (const step of chunk.steps) {
      contents.push(`<circle cx="${padding + 24}" cy="${stepY - 5}" r="5" fill="#218c7d"/>`)
      const lines = stepLines(step)
      contents.push(text(lines.title, padding + 40, stepY, 14, 22, 700))
      stepY += lines.title.length * 22
      if (lines.details.length) {
        contents.push(text(lines.details, padding + 40, stepY, 12, 18, 400, '#555f68'))
        stepY += lines.details.length * 18
      }
      if (lines.metadata.length) {
        contents.push(text(lines.metadata, padding + 40, stepY, 11, 16, 400, '#626b70'))
        stepY += lines.metadata.length * 16
      }
      stepY += 18
    }
    y += chunkHeight + 20
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fffdf7"/>${contents.join('')}</svg>`
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const image = new Image()
    image.src = svgUrl
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not render the flow image.'))
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Image export is not supported by this browser.')
    if (format === 'jpg') {
      context.fillStyle = '#fffdf7'
      context.fillRect(0, 0, width, height)
    }
    context.drawImage(image, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format === 'jpg' ? 'image/jpeg' : 'image/png'))
    if (!blob) throw new Error('Could not create the flow image.')
    downloadBlob(blob, `${flow.title || 'taskflow'}.${format}`)
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

function AutoResizeTextarea({ value, ...props }: { value: string } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows' | 'value'>) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${textarea.scrollHeight}px`
  }, [value])

  return <textarea {...props} ref={textareaRef} value={value} rows={1} />
}

function ConfettiCelebration() {
  const colors = ['#25b6a2', '#7669bd', '#ffe342', '#fe7070', '#2dbcf7', '#66dc17']

  return (
    <div className="confetti-celebration" aria-hidden="true">
      {Array.from({ length: 48 }, (_, index) => (
        <span
          key={index}
          style={{
            left: `${(index * 47) % 100}%`,
            backgroundColor: colors[index % colors.length],
            animationDelay: `${(index % 12) * 35}ms`,
          }}
        />
      ))}
    </div>
  )
}

function readLibrary(): { flows: Taskflow[]; folders: FlowFolder[]; flowFolders: Record<string, string>; message: string } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { flows: [], folders: [], flowFolders: {}, message: '' }

    const parsed: unknown = JSON.parse(saved)
    if (Array.isArray(parsed)) {
      const normalized = parsed.map(normalizeTaskflow)
      if (normalized.every((flow): flow is Taskflow => flow !== null)) {
        return { flows: normalized, folders: [], flowFolders: {}, message: '' }
      }
    }
    if (parsed && typeof parsed === 'object' && 'flows' in parsed && 'folders' in parsed && 'flowFolders' in parsed) {
      const savedLibrary = parsed as { flows: unknown; folders: unknown; flowFolders: unknown }
      if (
        Array.isArray(savedLibrary.flows) &&
        Array.isArray(savedLibrary.folders) &&
        savedLibrary.flowFolders &&
        typeof savedLibrary.flowFolders === 'object' &&
        !Array.isArray(savedLibrary.flowFolders)
      ) {
        const flows = savedLibrary.flows.map(normalizeTaskflow)
        const folders = savedLibrary.folders
        if (
          flows.every((flow): flow is Taskflow => flow !== null) &&
          folders.every((folder): folder is FlowFolder =>
            Boolean(folder && typeof folder === 'object' && 'id' in folder && 'name' in folder &&
              typeof folder.id === 'string' && typeof folder.name === 'string'),
          )
        ) {
          const flowIds = new Set(flows.map((flow) => flow.id))
          const folderIds = new Set(folders.map((folder) => folder.id))
          const flowFolders = Object.fromEntries(
            Object.entries(savedLibrary.flowFolders).filter(
              ([flowId, folderId]) =>
                flowIds.has(flowId) && typeof folderId === 'string' && folderIds.has(folderId),
            ),
          )
          return { flows, folders, flowFolders, message: '' }
        }
      }
    }
    return { flows: [], folders: [], flowFolders: {}, message: 'Saved flows could not be read. New changes will be saved here.' }
  } catch (error) {
    console.error('Unable to load saved TaskFlow flows.', error)
    return { flows: [], folders: [], flowFolders: {}, message: 'Browser storage is unavailable. Changes may not be saved.' }
  }
}

const stepIconArtwork: Record<StepType, ReactNode> = {
  start: <><path d="M5 20V4" /><path d="M5 5h13l-4 4 4 4H5" /></>,
  focus: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" /></>,
  note: <><path d="M6 3.5h9l4 4V20H6z" /><path d="M15 3.5V8h4M9 12h7M9 15h7M9 18h4" /></>,
  break: <><path d="M5 9h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 11h2a2 2 0 0 1 0 4h-2M8 5c0-1 1-1 1-2M12 5c0-1 1-1 1-2" /></>,
  finish: <><path d="M5 20V4" /><path d="M5 5h13l-4 4 4 4H5" /><path d="m8 9 1.5 1.5L12 8" /></>,
}

function StepIcon({ type }: { type: StepType }) {
  return (
    <svg className="step-icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {stepIconArtwork[type]}
    </svg>
  )
}

function ExampleIcon({ name }: { name: string }) {
  return (
    <svg className="example-icon" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === 'book' ? (
        <><path d="M5 9c5-1.5 10-.4 15 3v21c-5-3.4-10-4.5-15-3z" /><path d="M35 9c-5-1.5-10-.4-15 3v21c5-3.4 10-4.5 15-3z" /><path d="M10 15c2.5 0 4.7.6 7 2M10 20c2.5 0 4.7.6 7 2M30 15c-2.5 0-4.7.6-7 2M30 20c-2.5 0-4.7.6-7 2" /></>
      ) : (
        <><circle cx="20" cy="20" r="7" /><path d="M20 3v5M20 32v5M3 20h5M32 20h5M8 8l4 4M28 28l4 4M32 8l-4 4M12 28l-4 4" /><path d="m17 20 2 2 4-5" /></>
      )}
    </svg>
  )
}

const tutorialSlides = [
  {
    title: 'Start with the goal',
    description: 'Name your task, then use the yellow goal card to say what you want to get done, learn, or feel ready for.',
  },
  {
    title: 'Break it into chunks',
    description: 'Add a few colored chunks for the parts of your task. Each has its own outcome and subtask tracker.',
  },
  {
    title: 'Add simple steps',
    description: 'Choose Start, Action, Note, Break, or Finish. Need a starting point? Quick ideas add a ready-to-edit step.',
  },
  {
    title: 'Check off your progress',
    description: 'Check off steps as you go, including Finish. A chunk counts as complete when all its pieces are checked.',
  },
]

function TutorialIllustration({ index }: { index: number }) {
  if (index === 0) {
    return (
      <div className="tutorial-illustration goal-illustration" aria-hidden="true">
        <span className="tutorial-demo-icon"><StepIcon type="focus" /></span>
        <div><small>OVERALL GOAL</small><strong>Feel ready for the quiz</strong></div>
      </div>
    )
  }
  if (index === 1) {
    return (
      <div className="tutorial-illustration chunks-illustration" aria-hidden="true">
        <span className="tutorial-mini-chunk chunk-a">Review notes</span>
        <span className="tutorial-mini-connector" />
        <span className="tutorial-mini-chunk chunk-b">Try practice</span>
        <span className="tutorial-mini-connector" />
        <span className="tutorial-mini-chunk chunk-c">Check answers</span>
      </div>
    )
  }
  if (index === 2) {
    return (
      <div className="tutorial-illustration action-illustration" aria-hidden="true">
        <span className="tutorial-demo-icon"><StepIcon type="focus" /></span>
        <div><small>ACTION</small><strong>Read one section</strong><span>15 min · edit this idea</span></div>
      </div>
    )
  }
  return (
    <div className="tutorial-illustration progress-illustration" aria-hidden="true">
      <div><span className="tutorial-demo-check checked" /><strong>Read one section</strong></div>
      <div><span className="tutorial-demo-check checked" /><strong>Finish this chunk</strong></div>
      <span className="tutorial-demo-progress"><span /></span>
      <small>1 OF 1 CHUNKS COMPLETE</small>
    </div>
  )
}

function TutorialDialog({ index, onClose, onChangeStep }: { index: number; onClose: () => void; onChangeStep: (step: number) => void }) {
  const slide = tutorialSlides[index]
  const isLastStep = index === tutorialSlides.length - 1
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') return

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [onClose])

  return (
    <div className="tutorial-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section ref={dialogRef} className="tutorial-dialog" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
        <button ref={closeButtonRef} className="tutorial-close" type="button" aria-label="Close tutorial" onClick={onClose}>×</button>
        <div className="tutorial-eyebrow">QUICK TOUR <span>STEP {index + 1} OF {tutorialSlides.length}</span></div>
        <div className="tutorial-progress"><span style={{ width: `${((index + 1) / tutorialSlides.length) * 100}%` }} /></div>
        <TutorialIllustration index={index} />
        <h2 id="tutorial-title">{slide.title}</h2>
        <p>{slide.description}</p>
        <div className="tutorial-dots" role="group" aria-label="Tutorial steps">
          {tutorialSlides.map((item, stepIndex) => (
            <button
              className={stepIndex === index ? 'current' : ''}
              type="button"
              key={item.title}
              aria-label={`Go to step ${stepIndex + 1}: ${item.title}`}
              aria-current={stepIndex === index ? 'step' : undefined}
              onClick={() => onChangeStep(stepIndex)}
            />
          ))}
        </div>
        <div className="tutorial-actions">
          <button className="tutorial-skip" type="button" onClick={onClose}>Skip tour</button>
          <div>
            {index > 0 && <button className="tutorial-back" type="button" onClick={() => onChangeStep(index - 1)}>Back</button>}
            <button className="tutorial-next" type="button" onClick={() => isLastStep ? onClose() : onChangeStep(index + 1)}>
              {isLastStep ? 'Done' : 'Next'} <span>{isLastStep ? '✓' : '→'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

function App() {
  const [initialState] = useState(readLibrary)
  const initialFlowId = initialState.flows.find((flow) => flow.id === getFlowIdFromUrl())?.id ?? null
  const [flows, setFlows] = useState(initialState.flows)
  const [folders, setFolders] = useState(initialState.folders)
  const [flowFolders, setFlowFolders] = useState(initialState.flowFolders)
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [storageMessage, setStorageMessage] = useState(initialState.message)
  const [hasChanges, setHasChanges] = useState(false)
  const [page, setPage] = useState<Page>(initialFlowId ? 'editor' : 'flows')
  const [activeFlowId, setActiveFlowId] = useState<string | null>(initialFlowId)
  const [hasSeenTutorial, setHasSeenTutorial] = useState(() => {
    try {
      return localStorage.getItem(TUTORIAL_SEEN_KEY) === 'true'
    } catch (error) {
      console.error('Unable to read TaskFlow tutorial preference.', error)
      return false
    }
  })
  const [tutorialStep, setTutorialStep] = useState<number | null>(null)
  const [quickIdeasChunkId, setQuickIdeasChunkId] = useState<string | null>(null)
  const [celebrationId, setCelebrationId] = useState(0)
  const [draggingChunkId, setDraggingChunkId] = useState<string | null>(null)
  const [draggingStep, setDraggingStep] = useState<{ chunkId: string; stepId: string } | null>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const folderArchiveInputRef = useRef<HTMLInputElement>(null)
  const folderImportInputRef = useRef<HTMLInputElement>(null)
  const currentUrlRef = useRef(window.location.href)
  const routeInitializedRef = useRef(false)
  const activeFlow = flows.find((flow) => flow.id === activeFlowId)
  const selectedFolder = folders.find((folder) => folder.id === selectedFolderId)
  const visibleFlows = selectedFolderId
    ? flows.filter((flow) => flowFolders[flow.id] === selectedFolderId)
    : flows
  const selectedFolderFlows = selectedFolderId
    ? flows.filter((flow) => flowFolders[flow.id] === selectedFolderId)
    : []
  const activeProgress = activeFlow ? getFlowProgress(activeFlow) : { completed: 0, total: 0, percent: 0 }
  const closeTutorial = useCallback(() => setTutorialStep(null), [])

  useLayoutEffect(() => {
    if (page === 'editor' && activeFlowId) window.scrollTo(0, 0)
  }, [activeFlowId, page])

  const showTutorial = () => {
    setTutorialStep(0)
    if (hasSeenTutorial) return
    setHasSeenTutorial(true)
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, 'true')
    } catch (error) {
      console.error('Unable to save TaskFlow tutorial preference.', error)
      setStorageMessage('Could not save your tour preference in this browser.')
    }
  }

  useEffect(() => {
    const handlePopState = () => {
      currentUrlRef.current = window.location.href
      const requestedFlowId = getFlowIdFromUrl()
      const flowId = flows.some((flow) => flow.id === requestedFlowId) ? requestedFlowId : null
      setActiveFlowId(flowId)
      setPage(flowId ? 'editor' : 'flows')
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [flows])

  useEffect(() => {
    const url = new URL(window.location.href)
    if (page === 'editor' && activeFlow) url.searchParams.set(FLOW_QUERY_PARAM, activeFlow.id)
    else url.searchParams.delete(FLOW_QUERY_PARAM)

    if (!routeInitializedRef.current) {
      routeInitializedRef.current = true
      if (!initialFlowId && window.location.search !== url.search) {
        window.history.replaceState(null, '', url)
        currentUrlRef.current = url.href
      }
      return
    }

    if (url.href !== currentUrlRef.current) {
      window.history.pushState(null, '', url)
      currentUrlRef.current = url.href
    }
  }, [activeFlow, initialFlowId, page])

  const saveLibrary = (nextFlows: Taskflow[], nextFolders = folders, nextFlowFolders = flowFolders) => {
    setFlows(nextFlows)
    setFolders(nextFolders)
    setFlowFolders(nextFlowFolders)
    setHasChanges(true)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        flows: nextFlows,
        folders: nextFolders,
        flowFolders: nextFlowFolders,
      }))
      setStorageMessage('')
    } catch (error) {
      console.error('Unable to save TaskFlow flows.', error)
      setStorageMessage('Could not save changes in this browser.')
    }
  }

  const saveFlows = (nextFlows: Taskflow[]) => saveLibrary(nextFlows)

  const updateFlow = (updater: (flow: Taskflow) => Taskflow) => {
    if (!activeFlow) return
    saveFlows(flows.map((flow) => (flow.id === activeFlow.id ? updater(flow) : flow)))
  }

  const updateChunk = (chunkId: string, updater: (chunk: FlowChunk) => FlowChunk) => {
    updateFlow((flow) => ({
      ...flow,
      blocks: flow.blocks.map((chunk) => (chunk.id === chunkId ? updater(chunk) : chunk)),
    }))
  }

  const removeChunk = (chunkId: string) => {
    const chunk = activeFlow?.blocks.find((item) => item.id === chunkId)
    if (!chunk || !window.confirm(`Delete "${chunk.title || 'Untitled chunk'}" and its steps? This cannot be undone.`)) return
    updateFlow((flow) => ({ ...flow, blocks: flow.blocks.filter((item) => item.id !== chunkId) }))
  }

  const updateStep = (chunkId: string, stepId: string, updater: (step: FlowStep) => FlowStep) => {
    updateChunk(chunkId, (chunk) => ({
      ...chunk,
      steps: chunk.steps.map((step) => (step.id === stepId ? updater(step) : step)),
    }))
  }

  const updateStepCompletion = (chunkId: string, stepId: string, done: boolean) => {
    if (!activeFlow) return
    const nextFlow = {
      ...activeFlow,
      blocks: activeFlow.blocks.map((chunk) =>
        chunk.id === chunkId
          ? {
              ...chunk,
              steps: chunk.steps.map((step) => (step.id === stepId ? { ...step, done } : step)),
            }
          : chunk,
      ),
    }
    const previousChunk = activeFlow.blocks.find((chunk) => chunk.id === chunkId)
    const nextChunk = nextFlow.blocks.find((chunk) => chunk.id === chunkId)
    if (!previousChunk || !nextChunk) return
    const completedChunk = !getChunkProgress(previousChunk).isComplete && getChunkProgress(nextChunk).isComplete
    const completedTask = !getFlowProgress(activeFlow).isComplete && getFlowProgress(nextFlow).isComplete

    saveFlows(flows.map((flow) => (flow.id === activeFlow.id ? nextFlow : flow)))
    if (done && (completedChunk || completedTask)) setCelebrationId((current) => current + 1)
  }

  const startFlow = (flow: Taskflow) => {
    const nextFlowFolders = selectedFolderId
      ? { ...flowFolders, [flow.id]: selectedFolderId }
      : flowFolders
    saveLibrary([...flows, flow], folders, nextFlowFolders)
    setActiveFlowId(flow.id)
    setPage('editor')
    if (!hasSeenTutorial) showTutorial()
  }

  const removeFlow = (flowId: string) => {
    const flow = flows.find((item) => item.id === flowId)
    if (!flow || !window.confirm(`Delete "${flow.title || 'Untitled flow'}"? This cannot be undone.`)) return
    const nextFlowFolders = { ...flowFolders }
    delete nextFlowFolders[flowId]
    saveLibrary(flows.filter((item) => item.id !== flowId), folders, nextFlowFolders)
  }

  const createFolder = () => {
    const name = window.prompt('Name your folder')
    if (name === null) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      window.alert('Enter a folder name to create a folder.')
      return
    }
    if (folders.some((folder) => folder.name.toLocaleLowerCase() === trimmedName.toLocaleLowerCase())) {
      window.alert('A folder with that name already exists.')
      return
    }
    const folder = { id: createId(), name: trimmedName }
    saveLibrary(flows, [...folders, folder], flowFolders)
    setSelectedFolderId(folder.id)
  }

  const moveFlowToFolder = (flowId: string, folderId: string) => {
    const nextFlowFolders = { ...flowFolders }
    if (folderId) nextFlowFolders[flowId] = folderId
    else delete nextFlowFolders[flowId]
    saveLibrary(flows, folders, nextFlowFolders)
  }

  const importFlow = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text())
      const normalized = normalizeTaskflow(parsed)
      if (!normalized) throw new Error('This file does not contain a valid TaskFlow flow.')
      const imported = copyTaskflowWithNewIds(normalized)
      const nextFlowFolders = selectedFolderId
        ? { ...flowFolders, [imported.id]: selectedFolderId }
        : flowFolders
      saveLibrary([...flows, imported], folders, nextFlowFolders)
      setActiveFlowId(imported.id)
      setPage('editor')
    } catch (error) {
      console.error('Unable to import TaskFlow flow.', error)
      Swal.fire(error instanceof Error ? error.message : 'Unable to import this flow.')
    } finally {
      if (importInputRef.current) importInputRef.current.value = ''
    }
  }

  const importTaskflowFiles = async (
    files: Array<{ name: string; readText: () => Promise<string> }>,
    sourceFolderName: string,
  ) => {
    const taskflowFiles = files.filter((file) => file.name.toLowerCase().endsWith('.taskflow'))
    if (!taskflowFiles.length) {
      Swal.fire('This folder does not contain any .taskflow files.')
      return
    }

    try {
      const importedFlows = await Promise.all(taskflowFiles.map(async (file): Promise<Taskflow> => {
        const text = await file.readText()
        let parsed: unknown
        try {
          parsed = JSON.parse(text)
        } catch {
          throw new Error(`"${file.name}" is not valid JSON.`)
        }
        const normalized = normalizeTaskflow(parsed)
        if (!normalized) throw new Error(`"${file.name}" does not contain a valid TaskFlow flow.`)
        return copyTaskflowWithNewIds(normalized)
      }))
      const folderName = sourceFolderName.trim() || 'Imported flows'

      const { isConfirmed, isDenied } = await Swal.fire({
        title: 'Where would you like to import these flows?',
        showDenyButton: true,
        showCancelButton: false,
        confirmButtonText: 'New Folder',
        denyButtonText: 'Add to Existing Folder',
        confirmButtonColor: '#ba23f6',
        denyButtonColor: '#2dbcf7',
        didOpen: () => {
          const denyButton = Swal.getDenyButton()
          if (denyButton) denyButton.disabled = folders.length === 0
        },
      })
      if (!isConfirmed && !isDenied) return

      let nextFolders = folders
      let destinationFolderId: string

      if (isDenied) {
        const { value: chosenFolderId, isConfirmed: folderChosen } = await Swal.fire({
          title: 'Select folder to import into',
          input: 'select',
          inputOptions: Object.fromEntries(folders.map((folder) => [folder.id, folder.name])),
          inputPlaceholder: 'Select a folder',
          showCancelButton: true,
          inputValidator: (value) => value ? undefined : 'Please select a folder.',
        })
        if (!folderChosen || !chosenFolderId) return
        destinationFolderId = chosenFolderId
      } else {
        let uniqueName = folderName
        let suffix = 2
        while (folders.some((folder) => folder.name.toLocaleLowerCase() === uniqueName.toLocaleLowerCase())) {
          uniqueName = `${folderName} (${suffix})`
          suffix += 1
        }
        const newFolder = { id: createId(), name: uniqueName }
        nextFolders = [...folders, newFolder]
        destinationFolderId = newFolder.id
      }

      const nextFlowFolders = { ...flowFolders }
      importedFlows.forEach((flow) => {
        nextFlowFolders[flow.id] = destinationFolderId
      })
      saveLibrary([...flows, ...importedFlows], nextFolders, nextFlowFolders)
      setSelectedFolderId(destinationFolderId)
      setPage('flows')
    } catch (error) {
      console.error('Unable to import TaskFlow folder.', error)
      Swal.fire(error instanceof Error ? error.message : 'Unable to import this folder.')
    }
  }

  const importTaskflowArchive = async (file: File) => {
    try {
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
      const taskflowFiles = Object.entries(entries)
        .filter(([name]) => name.toLowerCase().endsWith('.taskflow'))
        .map(([name, content]) => ({
          name: name.split('/').pop() || name,
          readText: async () => strFromU8(content),
        }))
      await importTaskflowFiles(taskflowFiles, file.name.replace(/\.zip$/i, ''))
    } catch (error) {
      console.error('Unable to read TaskFlow folder archive.', error)
      Swal.fire(error instanceof Error ? error.message : 'Unable to read this ZIP file.')
    } finally {
      if (folderArchiveInputRef.current) folderArchiveInputRef.current.value = ''
    }
  }

  const chooseFolderImportSource = () => {
    Swal.fire({
      title: " What type of folder is it?",
      text: "Choose the type of folder you want to import.",
      showDenyButton: true,
      showCancelButton: false,
      confirmButtonText: ".zip",
      denyButtonText: `Regular Folder`,
      confirmButtonColor: '#ba23f6', // Custom confirm color
      denyButtonColor: '#2dbcf7',    // Custom deny color
    }).then((result) => {
      /* Read more about isConfirmed, isDenied below */
      if (result.isConfirmed) folderArchiveInputRef.current?.click()
      else if (result.isDenied) folderImportInputRef.current?.click()
    });
    
    // const importZip = window.confirm('Choose OK to import a ZIP file. Choose Cancel to select a regular folder.')
    // if (importZip) folderArchiveInputRef.current?.click()
    // else folderImportInputRef.current?.click()
  }

  const importTaskflowDirectory = async (files: FileList) => {
    const directoryFiles = Array.from(files)
    const sourceFolderName = directoryFiles
      .find((file) => file.webkitRelativePath)
      ?.webkitRelativePath.split('/')[0] ?? 'Imported flows'
    try {
      await importTaskflowFiles(
        directoryFiles.map((file) => ({ name: file.name, readText: () => file.text() })),
        sourceFolderName,
      )
    } finally {
      if (folderImportInputRef.current) folderImportInputRef.current.value = ''
    }
  }

  const reorderChunks = (sourceId: string, targetId: string) => {
    if (sourceId === targetId || !activeFlow) return
    const sourceIndex = activeFlow.blocks.findIndex((chunk) => chunk.id === sourceId)
    const targetIndex = activeFlow.blocks.findIndex((chunk) => chunk.id === targetId)
    if (sourceIndex < 0 || targetIndex < 0) return
    const blocks = [...activeFlow.blocks]
    const [moved] = blocks.splice(sourceIndex, 1)
    blocks.splice(targetIndex, 0, moved)
    updateFlow((flow) => ({ ...flow, blocks }))
  }

  const reorderSteps = (chunkId: string, sourceId: string, targetId: string) => {
    if (sourceId === targetId) return
    const chunk = activeFlow?.blocks.find((item) => item.id === chunkId)
    if (!chunk) return
    const sourceIndex = chunk.steps.findIndex((step) => step.id === sourceId)
    const targetIndex = chunk.steps.findIndex((step) => step.id === targetId)
    if (sourceIndex < 0 || targetIndex < 0) return
    const movedStep = chunk.steps[sourceIndex]
    if (movedStep.type === 'finish' || chunk.steps[targetIndex].type === 'finish') return
    const steps = [...chunk.steps]
    const [moved] = steps.splice(sourceIndex, 1)
    steps.splice(targetIndex, 0, moved)
    updateChunk(chunkId, (current) => ({ ...current, steps }))
  }

  const addExample = (example: (typeof flowExamples)[number]) => {
    startFlow(copyExample(example))
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setPage('flows')} aria-label="TaskFlow home">
          <span className="brand-mark"><span /></span>
          <span className="brand-copy"><strong>taskflow</strong><small>little steps, big results</small></span>
        </button>

        <nav className="main-nav" aria-label="Main navigation">
          <button className={`nav-link ${page !== 'examples' ? 'active' : ''}`} type="button" onClick={() => setPage('flows')}>My flows</button>
          <button className={`nav-link ${page === 'examples' ? 'active' : ''}`} type="button" onClick={() => setPage('examples')}>Examples <span className="nav-spark">✳</span></button>
          <button className="nav-link tutorial-nav-link" type="button" onClick={showTutorial} aria-label="How it works">
            <span className="tutorial-help-mark" aria-hidden="true">?</span><span className="tutorial-nav-label">How it works</span>
          </button>
        </nav>

        <div className="topbar-actions">
          <span className={`save-status ${storageMessage ? 'has-error' : ''}`}><span />{storageMessage || (hasChanges ? 'Saved' : 'Saved on this device')}</span>
          <button className="new-flow-button" type="button" onClick={() => startFlow(createFlow())}><span>+</span> New flow</button>
        </div>
      </header>

      <main className="page-content">
        {page === 'flows' && (
          <section className="home-page">
            <div className="welcome-panel">
              <div className="welcome-copy">
                <div className="eyebrow"><span className="eyebrow-star">✳</span> YOUR PERSONAL TIME BLOCK PLANNER</div>
                <h1>Make a little progress.<br /><span>It adds up.</span></h1>
                <p>Turn homework, big plans, and everyday stuff into friendly little flows you can actually start.</p>
                <div className="welcome-actions">
                  <button className="primary-button" type="button" onClick={() => startFlow(createFlow())}>Make a flow <span>↗</span></button>
                  <button className="text-button" type="button" onClick={() => setPage('examples')}>See example flows</button>
                </div>
              </div>
              <div className="welcome-art" aria-hidden="true">
                <span className="art-sun">✳</span>
                <div className="art-node art-node-top">big idea</div>
                <span className="art-line art-line-one" />
                <div className="art-node art-node-left">one small step</div>
                <div className="art-node art-node-right">take a break</div>
                <span className="art-line art-line-two" />
                <div className="art-node art-node-bottom">you did it!</div>
                <span className="art-dot art-dot-one" />
                <span className="art-dot art-dot-two" />
              </div>
              <span className="welcome-scribble" aria-hidden="true">↗</span>
            </div>

            <div className="section-title-row">
              <div>
                <div className="section-kicker">YOUR LAUNCHPAD</div>
                <h2>{selectedFolder?.name ?? 'My flows'} <span className="count-pill">{visibleFlows.length}</span></h2>
              </div>
              <div className="flow-home-actions">
                <input
                  ref={importInputRef}
                  className="sr-only"
                  type="file"
                  accept="application/json,.json,.taskflow"
                  aria-label="Choose a TaskFlow flow file to import"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void importFlow(file)
                  }}
                />
                <input
                  ref={folderArchiveInputRef}
                  className="sr-only"
                  type="file"
                  accept="application/zip,.zip"
                  aria-label="Choose a ZIP archive containing TaskFlow flows"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void importTaskflowArchive(file)
                  }}
                />
                <input
                  ref={folderImportInputRef}
                  className="sr-only"
                  type="file"
                  multiple
                  webkitdirectory = ""
                  aria-label="Choose a folder containing TaskFlow files to import"
                  onChange={(event) => {
                    const files = event.target.files
                    if (!files) return
                    const correctly_formatted = Array.from(files).every((file) => file.name.toLowerCase().endsWith('.taskflow'))
                    if (!correctly_formatted) {
                      window.alert('Please select only .taskflow files.')
                      return
                    }
                    if (correctly_formatted) void importTaskflowDirectory(files)
                  }}
                />
                <button className="small-link flow-home-action-button" type="button" onClick={() => importInputRef.current?.click()}>Import flow</button>
                <button className="small-link flow-home-action-button" type="button" onClick={chooseFolderImportSource}>Import folder</button>
                <button className="small-link flow-home-action-button flow-home-new-folder" type="button" onClick={createFolder}>+ New folder</button>
                {selectedFolder && (
                  <button
                    className="small-link flow-home-action-button flow-home-export-folder"
                    type="button"
                    disabled={!selectedFolderFlows.length}
                    onClick={() => {
                      try {
                        exportFolderZip(selectedFolder, selectedFolderFlows)
                      } catch (error) {
                        console.error('Unable to export TaskFlow folder.', error)
                        window.alert(error instanceof Error ? error.message : 'Unable to export this folder.')
                      }
                    }}
                  >
                    Export folder ZIP
                  </button>
                )}
                <button className="small-link flow-home-action-button flow-home-browse" type="button" onClick={() => setPage('examples')}>Browse examples →</button>
              </div>
            </div>

            <nav className="folder-nav" aria-label="Flow folders">
              <button
                className={`folder-tab ${selectedFolderId === null ? 'active' : ''}`}
                type="button"
                aria-pressed={selectedFolderId === null}
                onClick={() => setSelectedFolderId(null)}
              >
                All flows <span>{flows.length}</span>
              </button>
              {folders.map((folder) => (
                <button
                  className={`folder-tab ${selectedFolderId === folder.id ? 'active' : ''}`}
                  type="button"
                  aria-pressed={selectedFolderId === folder.id}
                  key={folder.id}
                  onClick={() => setSelectedFolderId(folder.id)}
                >
                  <span aria-hidden="true">▰</span> {folder.name}
                  <span>{flows.filter((flow) => flowFolders[flow.id] === folder.id).length}</span>
                </button>
              ))}
            </nav>

            {visibleFlows.length > 0 ? (
              <div className="flow-grid">
                {visibleFlows.map((flow, index) => {
                  const progress = getFlowProgress(flow)
                  return (
                    <article className={`flow-card card-color-${index % 4}`} key={flow.id}>
                      <button className="flow-card-open" type="button" onClick={() => { setActiveFlowId(flow.id); setPage('editor') }}>
                        <div className="flow-card-top">
                          <span className={`category-sticker category-${flow.category}`}>{CATEGORY_LABELS[flow.category]}</span>
                          <span className="flow-card-arrow">↗</span>
                        </div>
                        <h3>{flow.title || 'Untitled flow'}</h3>
                        <p>{flow.goal || flow.description || 'Set an overall goal to keep this flow focused.'}</p>
                        <div className="card-flow-preview" aria-hidden="true">
                          {flow.blocks.slice(0, 3).map((chunk, chunkIndex) => (
                            <span className={`mini-node mini-node-${chunkIndex % 3}`} key={chunk.id}>{chunk.title || 'New chunk'}</span>
                          ))}
                          {flow.blocks.length > 3 && <span className="mini-more">+{flow.blocks.length - 3}</span>}
                        </div>
                        <div className="flow-card-footer">
                          <span>{flow.blocks.length} {flow.blocks.length === 1 ? 'chunk' : 'chunks'}</span>
                          <span>{progress.completed}/{progress.total} chunks done</span>
                        </div>
                        <div className="card-progress"><span style={{ width: `${progress.percent}%` }} /></div>
                      </button>
                      <label className="flow-folder-picker">
                        <span className="sr-only">Folder for {flow.title || 'Untitled flow'}</span>
                        <select
                          aria-label={`Folder for ${flow.title || 'Untitled flow'}`}
                          value={flowFolders[flow.id] ?? ''}
                          onChange={(event) => moveFlowToFolder(flow.id, event.target.value)}
                        >
                          <option value="">All flows (no folder)</option>
                          {folders.map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
                        </select>
                      </label>
                      <button className="delete-flow-button" type="button" aria-label={`Delete ${flow.title}`} onClick={() => removeFlow(flow.id)}>×</button>
                    </article>
                  )
                })}
                <button className="add-flow-card" type="button" onClick={() => startFlow(createFlow())}>
                  <span className="add-flow-plus">+</span><strong>Start something new</strong><small>A task, a plan, or a tiny goal</small>
                </button>
              </div>
            ) : (
              <div className="empty-flows">
                <div className="empty-flow-art" aria-hidden="true">
                  <span className="empty-node empty-node-purple" />
                  <span className="empty-connector" />
                  <span className="empty-node empty-node-yellow" />
                  <span className="empty-connector" />
                  <span className="empty-node empty-node-teal" />
                </div>
                <h3>{selectedFolder ? `Nothing in ${selectedFolder.name} yet.` : 'Your next big thing starts small.'}</h3>
                <p>{selectedFolder ? 'Create a flow here, or move an existing flow into this folder.' : 'Make your first flow from scratch, or borrow a little inspiration from the examples.'}</p>
                <div className="empty-actions">
                  <button className="primary-button" type="button" onClick={() => startFlow(createFlow())}>{selectedFolder ? 'Create a flow' : 'Create my first flow'} <span>↗</span></button>
                  {!selectedFolder && <button className="text-button" type="button" onClick={() => setPage('examples')}>Explore examples</button>}
                </div>
              </div>
            )}
          </section>
        )}

        {page === 'examples' && (
          <section className="examples-page">
            <button className="back-link" type="button" onClick={() => setPage('flows')}>← My flows</button>
            <div className="page-intro">
              <div className="eyebrow"><span className="eyebrow-star">✳</span> A LITTLE INSPIRATION</div>
              <h1>Borrow a flow.<br /><span>Make it yours.</span></h1>
              <p>Start with an idea and change anything you like. These examples are just friendly starting points.</p>
            </div>
            <div className="example-grid">
              {flowExamples.map((example, index) => (
                <article className={`example-card example-color-${index % 3}`} key={example.id}>
                  <ExampleIcon name={example.icon} />
                  <span className={`category-sticker category-${example.category}`}>{CATEGORY_LABELS[example.category]}</span>
                  <h2>{example.title}</h2>
                  <p>{example.summary}</p>
                  <div className="example-preview">
                    {example.blocks.map((chunk, chunkIndex) => (
                      <div className="example-preview-row" key={chunk.id}>
                        <span className={`preview-dot preview-dot-${chunkIndex % 3}`} />
                        <span>{chunk.title}</span>
                        {chunkIndex < example.blocks.length - 1 && <span className="preview-link" />}
                      </div>
                    ))}
                  </div>
                  <button className="example-use-button" type="button" onClick={() => addExample(example)}>Use this flow <span>↗</span></button>
                </article>
              ))}
            </div>
            <p className="examples-note">Your copy is saved with your flows. The original examples stay untouched.</p>
          </section>
        )}

        {page === 'editor' && activeFlow && (
          <section className="editor-page">
            <div className="editor-toolbar">
              <button className="back-link" type="button" onClick={() => setPage('flows')}>← My flows</button>
              <div className="editor-export-actions" aria-label="Export flow">
                <button type="button" onClick={() => exportFlowJson(activeFlow)}>Export .taskflow</button>
                <button type="button" onClick={() => exportFlowPdf(activeFlow)}>Export PDF</button>
                <button type="button" onClick={() => void exportFlowImage(activeFlow, 'jpg').catch((error: unknown) => {
                  console.error('Unable to export TaskFlow image.', error)
                  window.alert(error instanceof Error ? error.message : 'Unable to export this image.')
                })}>JPG</button>
                <button type="button" onClick={() => void exportFlowImage(activeFlow, 'png').catch((error: unknown) => {
                  console.error('Unable to export TaskFlow image.', error)
                  window.alert(error instanceof Error ? error.message : 'Unable to export this image.')
                })}>PNG</button>
              </div>
              <label className={`category-picker category-${activeFlow.category}`}>
                <span>FOR</span>
                <select
                  aria-label="Flow category"
                  value={activeFlow.category}
                  onChange={(event) => updateFlow((flow) => ({ ...flow, category: event.target.value as FlowCategory }))}
                >
                  {Object.entries(CATEGORY_LABELS).map(([category, label]) => <option value={category} key={category}>{label}</option>)}
                </select>
                <span className="picker-chevron">⌄</span>
              </label>
            </div>

            <div className="editor-heading">
              <span className="task-field-label">YOUR TASK</span>
              <AutoResizeTextarea
                className="flow-title-input"
                aria-label="Task name"
                value={activeFlow.title}
                onChange={(event) => updateFlow((flow) => ({ ...flow, title: event.target.value }))}
                placeholder="Give this task a name..."
              />
              <div className="goal-prompt">
                <span className="goal-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 12 20 4M16 4h4v4" /></svg></span>
                <div className="goal-copy">
                  <label htmlFor="flow-goal">What’s the overall goal?</label>
                  <span>What do you want to get done, learn, or feel ready for?</span>
                </div>
                <AutoResizeTextarea
                  id="flow-goal"
                  className="overall-goal-input"
                  aria-label="Overall goal"
                  value={activeFlow.goal}
                  onChange={(event) => updateFlow((flow) => ({ ...flow, goal: event.target.value }))}
                  placeholder="For example: Understand this math unit and feel ready for Friday’s quiz."
                />
              </div>
              <label className="context-label" htmlFor="flow-description">EXTRA CONTEXT <span>(OPTIONAL)</span></label>
              <AutoResizeTextarea
                id="flow-description"
                className="flow-description-input"
                aria-label="Extra context"
                value={activeFlow.description}
                onChange={(event) => updateFlow((flow) => ({ ...flow, description: event.target.value }))}
                placeholder="Add a little background, deadline, or helpful detail."
              />
            </div>

            <div className="editor-progress">
              <div className="progress-copy">
                <span className="progress-sticker">CHUNKS COMPLETE</span>
                <strong>{activeProgress.completed} <small>of</small> {activeProgress.total} chunks done</strong>
              </div>
              <div className="progress-track" role="progressbar" aria-label="Task chunks completed" aria-valuemin={0} aria-valuemax={Math.max(1, activeProgress.total)} aria-valuenow={activeProgress.completed}><span style={{ width: `${activeProgress.percent}%` }} /></div>
              <strong className="progress-number">{activeProgress.percent}%</strong>
            </div>

            <div className="flow-canvas">
              <div className="canvas-heading">
                <div><span className="canvas-pin">✳</span><strong>YOUR FLOW</strong></div>
                <span>One thing at a time</span>
              </div>

              <div className="chunk-list">
                {activeFlow.blocks.map((chunk, chunkIndex) => {
                  const chunkIsFinished = chunk.steps.at(-1)?.type === 'finish'
                  const chunkProgress = getChunkProgress(chunk)
                  return (
                    <article
                      className={`flow-chunk ${draggingChunkId === chunk.id ? 'is-dragging' : ''}`}
                      key={chunk.id}
                      onDragOver={(event) => {
                        if (event.dataTransfer.types.includes(CHUNK_DRAG_TYPE)) event.preventDefault()
                      }}
                      onDrop={(event) => {
                        if (!event.dataTransfer.types.includes(CHUNK_DRAG_TYPE)) return
                        event.preventDefault()
                        event.stopPropagation()
                        const sourceId = event.dataTransfer.getData(CHUNK_DRAG_TYPE)
                        reorderChunks(sourceId, chunk.id)
                        setDraggingChunkId(null)
                      }}
                    >
                      <div className={`chunk-card chunk-tone-${chunkIndex % 5}`}>
                        <div className="chunk-header">
                          <span className="chunk-number">{String(chunkIndex + 1).padStart(2, '0')}</span>
                          <button
                            className="drag-handle chunk-drag-handle"
                            type="button"
                            draggable
                            aria-label={`Drag to reorder ${chunk.title || 'chunk'}`}
                            title="Drag to reorder chunk"
                            onDragStart={(event) => {
                              event.dataTransfer.setData(CHUNK_DRAG_TYPE, chunk.id)
                              event.dataTransfer.effectAllowed = 'move'
                              setDraggingChunkId(chunk.id)
                            }}
                            onDragEnd={() => setDraggingChunkId(null)}
                          >⠿</button>
                          <div className="chunk-title-group">
                            <span className="chunk-label">TASK CHUNK</span>
                            <label className="sr-only" htmlFor={`chunk-title-${chunk.id}`}>Chunk title</label>
                            <AutoResizeTextarea
                              id={`chunk-title-${chunk.id}`}
                              className="chunk-title-input"
                              value={chunk.title}
                              onChange={(event) => updateChunk(chunk.id, (current) => ({ ...current, title: event.target.value }))}
                              placeholder="Name this chunk"
                            />
                          </div>
                          <button className="chunk-delete" type="button" aria-label={`Delete ${chunk.title || 'chunk'}`} onClick={() => removeChunk(chunk.id)}>×</button>
                        </div>
                        <div className="chunk-outcome">
                          <span>WHEN THIS IS DONE...</span>
                          <label className="sr-only" htmlFor={`chunk-outcome-${chunk.id}`}>Chunk outcome</label>
                          <AutoResizeTextarea
                            id={`chunk-outcome-${chunk.id}`}
                            value={chunk.outcome}
                            onChange={(event) => updateChunk(chunk.id, (current) => ({ ...current, outcome: event.target.value }))}
                            placeholder="What will you have finished or figured out?"
                          />
                        </div>
                        <div className="chunk-progress">
                          <div className="chunk-progress-label">
                            <span>{chunkProgress.isComplete ? 'CHUNK COMPLETE' : 'SUBTASKS DONE'}</span>
                            <strong>{chunkProgress.completed} <small>/ {chunkProgress.total}</small> pieces</strong>
                          </div>
                          <div className="chunk-progress-track" role="progressbar" aria-label={`${chunk.title} subtasks completed`} aria-valuemin={0} aria-valuemax={Math.max(1, chunkProgress.total)} aria-valuenow={chunkProgress.completed}>
                            <span style={{ width: `${chunkProgress.percent}%` }} />
                          </div>
                        </div>
                      </div>

                      <div className="step-list">
                        {chunk.steps.map((step, stepIndex) => {
                          const isLast = stepIndex === chunk.steps.length - 1
                          return (
                            <div
                              className={`step-row ${draggingStep?.stepId === step.id ? 'is-dragging' : ''}`}
                              key={step.id}
                              onDragOver={(event) => {
                                if (event.dataTransfer.types.includes(STEP_DRAG_TYPE)) event.preventDefault()
                              }}
                              onDrop={(event) => {
                                if (!event.dataTransfer.types.includes(STEP_DRAG_TYPE)) return
                                event.preventDefault()
                                event.stopPropagation()
                                const sourceId = event.dataTransfer.getData(STEP_DRAG_TYPE)
                                if (draggingStep?.chunkId === chunk.id) reorderSteps(chunk.id, sourceId, step.id)
                                setDraggingStep(null)
                              }}
                            >
                              <span className={`step-connector ${step.type === 'finish' ? 'terminal' : ''}`} aria-hidden="true" />
                              <article className={`step-card step-${step.type} ${step.done ? 'is-done' : ''}`}>
                                <button
                                  className="drag-handle step-drag-handle"
                                  type="button"
                                  draggable={step.type !== 'finish'}
                                  aria-label={`Drag to reorder ${step.title || STEP_LABELS[step.type]} step`}
                                  title={step.type === 'finish' ? 'Finish steps stay at the end' : 'Drag to reorder step'}
                                  onDragStart={(event) => {
                                    if (step.type === 'finish') {
                                      event.preventDefault()
                                      return
                                    }
                                    event.dataTransfer.setData(STEP_DRAG_TYPE, step.id)
                                    event.dataTransfer.effectAllowed = 'move'
                                    setDraggingStep({ chunkId: chunk.id, stepId: step.id })
                                  }}
                                  onDragEnd={() => setDraggingStep(null)}
                                >⠿</button>
                                <span className="step-shape"><StepIcon type={step.type} /></span>
                                <label className="sr-only" htmlFor={`step-type-${step.id}`}>Step type</label>
                                <select
                                  id={`step-type-${step.id}`}
                                  className="step-type"
                                  value={step.type}
                                  onChange={(event) => updateStep(chunk.id, step.id, (current) => changeStepTemplate(current, event.target.value as StepType))}
                                >
                                  {STEP_TYPES.map((type) => <option key={type} value={type} disabled={type === 'finish' && !isLast}>{STEP_LABELS[type]}</option>)}
                                </select>
                                <div className="step-content">
                                  <label className="sr-only" htmlFor={`step-title-${step.id}`}>Step title</label>
                                  <AutoResizeTextarea
                                    id={`step-title-${step.id}`}
                                    className="step-title"
                                    value={step.title}
                                    onChange={(event) => updateStep(chunk.id, step.id, (current) => ({ ...current, title: event.target.value }))}
                                    placeholder={step.type === 'finish' ? 'Wrap up this chunk' : 'What is the next small thing?'}
                                  />
                                  <label className="sr-only" htmlFor={`step-details-${step.id}`}>Step note</label>
                                  <AutoResizeTextarea
                                    id={`step-details-${step.id}`}
                                    className="step-details"
                                    value={step.details}
                                    onChange={(event) => updateStep(chunk.id, step.id, (current) => ({ ...current, details: event.target.value }))}
                                    placeholder="Add a note, link, or reminder..."
                                  />
                                  <label className="sr-only" htmlFor={`step-location-${step.id}`}>Space or location (optional)</label>
                                  <input
                                    id={`step-location-${step.id}`}
                                    className="step-location"
                                    value={step.location ?? ''}
                                    onChange={(event) => updateStep(chunk.id, step.id, (current) => ({ ...current, location: event.target.value }))}
                                    placeholder="Where will you do this? (optional)"
                                  />
                                </div>
                                {step.type !== 'start' && step.type !== 'finish' && (
                                  <label className="duration-input">
                                    <span className="duration-label">TIME</span>
                                    <input
                                      type="number"
                                      min="1"
                                      max="480"
                                      value={step.minutes}
                                      aria-label={`Minutes set aside for ${step.title || STEP_LABELS[step.type]}`}
                                      onChange={(event) => updateStep(chunk.id, step.id, (current) => ({ ...current, minutes: Math.max(1, Number(event.target.value) || 1) }))}
                                    />
                                    <span>min</span>
                                  </label>
                                )}
                                {step.type !== 'start' && (
                                  <label className="step-check">
                                    <input
                                      type="checkbox"
                                      checked={step.done}
                                      onChange={(event) => updateStepCompletion(chunk.id, step.id, event.target.checked)}
                                      aria-label={`Mark ${step.title || STEP_LABELS[step.type]} complete`}
                                    />
                                    <span />
                                  </label>
                                )}
                                <button className="step-delete" type="button" aria-label={`Delete ${step.title || STEP_LABELS[step.type]} step`} onClick={() => updateChunk(chunk.id, (current) => ({ ...current, steps: current.steps.filter((item) => item.id !== step.id) }))}>×</button>
                              </article>
                            </div>
                          )
                        })}
                        {!chunkIsFinished ? (
                          <div className="add-step-row">
                            <span className="step-connector add-connector" aria-hidden="true" />
                            <div className="add-step-actions">
                              <button className="add-step-button" type="button" onClick={() => updateChunk(chunk.id, (current) => ({ ...current, steps: [...current.steps, createStep()] }))}>
                                <span>+</span> Add a step
                              </button>
                              <div className="quick-ideas-wrap">
                                <button
                                  className="quick-ideas-button"
                                  type="button"
                                  aria-expanded={quickIdeasChunkId === chunk.id}
                                  onClick={() => setQuickIdeasChunkId((current) => current === chunk.id ? null : chunk.id)}
                                >
                                  Quick ideas
                                </button>
                                {quickIdeasChunkId === chunk.id && (
                                  <div className="quick-ideas-menu" role="group" aria-label="Quick step ideas">
                                    <strong>Start with an idea</strong>
                                    {STEP_IDEAS.map((idea: StepIdea) => (
                                      <button
                                        className="quick-idea"
                                        type="button"
                                        key={idea.id}
                                        onClick={() => {
                                          updateChunk(chunk.id, (current) => ({ ...current, steps: [...current.steps, createStepFromIdea(idea)] }))
                                          setQuickIdeasChunkId(null)
                                        }}
                                      >
                                        <span>{idea.label}</span><small>{idea.minutes} min</small>
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="finished-note"><span>✓</span> This chunk has a finish line.</p>
                        )}
                      </div>
                    </article>
                  )
                })}
                {activeFlow.blocks.length === 0 && (
                  <div className="no-chunks">
                    <span>✳</span>
                    <p>Your flow is ready for its first chunk.</p>
                  </div>
                )}
              </div>

              <button className="add-chunk-button" type="button" onClick={() => updateFlow((flow) => ({ ...flow, blocks: [...flow.blocks, createChunk(flow.blocks.length + 1)] }))}>
                <span>+</span> Add another chunk
              </button>
            </div>

            <p className="editor-footer">Plans can change. Just take the next small step.</p>
          </section>
        )}
      </main>
      {tutorialStep !== null && (
        <TutorialDialog
          index={tutorialStep}
          onClose={closeTutorial}
          onChangeStep={setTutorialStep}
        />
      )}
      {celebrationId > 0 && <ConfettiCelebration key={celebrationId} />}
      <footer className="app-footer">
        <span><span>✳</span><br></br>taskflow</span> is <a href="https://github.com/Coding-Koala222/TaskFlow">Open-Source on GitHub</a> 
      </footer>
      <Analytics />
    </div>
  )
}

export default App
