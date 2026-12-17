import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { Analytics } from '@vercel/analytics/react'
import {
  CATEGORY_LABELS,
  STEP_LABELS,
  STEP_IDEAS,
  STEP_TYPES,
  changeStepTemplate,
  copyExample,
  createChunk,
  createFlow,
  createStep,
  createStepFromIdea,
  getChunkProgress,
  getFlowProgress,
  normalizeTaskflow,
  type FlowCategory,
  type FlowChunk,
  type FlowStep,
  type StepIdea,
  type StepType,
  type Taskflow,
} from './domain/taskflow'
import { flowExamples } from './examples'
import './App.css'

const STORAGE_KEY = 'taskflow-flows-v2'

type Page = 'flows' | 'examples' | 'editor'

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

function readFlows(): { flows: Taskflow[]; message: string } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { flows: [], message: '' }

    const parsed: unknown = JSON.parse(saved)
    if (Array.isArray(parsed)) {
      const normalized = parsed.map(normalizeTaskflow)
      if (normalized.every((flow): flow is Taskflow => flow !== null)) return { flows: normalized, message: '' }
    }
    return { flows: [], message: 'Saved flows could not be read. New changes will be saved here.' }
  } catch (error) {
    console.error('Unable to load saved TaskFlow flows.', error)
    return { flows: [], message: 'Browser storage is unavailable. Changes may not be saved.' }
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
  const [initialState] = useState(readFlows)
  const [flows, setFlows] = useState(initialState.flows)
  const [storageMessage, setStorageMessage] = useState(initialState.message)
  const [hasChanges, setHasChanges] = useState(false)
  const [page, setPage] = useState<Page>('flows')
  const [activeFlowId, setActiveFlowId] = useState<string | null>(null)
  const [tutorialStep, setTutorialStep] = useState<number | null>(null)
  const [quickIdeasChunkId, setQuickIdeasChunkId] = useState<string | null>(null)
  const [celebrationId, setCelebrationId] = useState(0)
  const activeFlow = flows.find((flow) => flow.id === activeFlowId)
  const activeProgress = activeFlow ? getFlowProgress(activeFlow) : { completed: 0, total: 0, percent: 0 }
  const closeTutorial = useCallback(() => setTutorialStep(null), [])

  const saveFlows = (nextFlows: Taskflow[]) => {
    setFlows(nextFlows)
    setHasChanges(true)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFlows))
      setStorageMessage('')
    } catch (error) {
      console.error('Unable to save TaskFlow flows.', error)
      setStorageMessage('Could not save changes in this browser.')
    }
  }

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
    saveFlows([...flows, flow])
    setActiveFlowId(flow.id)
    setPage('editor')
  }

  const removeFlow = (flowId: string) => {
    saveFlows(flows.filter((flow) => flow.id !== flowId))
  }

  const addExample = (example: (typeof flowExamples)[number]) => {
    startFlow(copyExample(example))
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setPage('flows')} aria-label="TaskFlow home">
          <span className="brand-mark"><span /></span>
          <span className="brand-copy"><strong>taskflow</strong><small>little steps, big things</small></span>
        </button>

        <nav className="main-nav" aria-label="Main navigation">
          <button className={`nav-link ${page !== 'examples' ? 'active' : ''}`} type="button" onClick={() => setPage('flows')}>My flows</button>
          <button className={`nav-link ${page === 'examples' ? 'active' : ''}`} type="button" onClick={() => setPage('examples')}>Examples <span className="nav-spark">✳</span></button>
          <button className="nav-link tutorial-nav-link" type="button" onClick={() => setTutorialStep(0)} aria-label="How it works">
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
                <div className="eyebrow"><span className="eyebrow-star">✳</span> YOUR PERSONAL + SCHOOL PLANNER</div>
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
                <div className="section-kicker">YOUR LITTLE LAUNCHPAD</div>
                <h2>My flows <span className="count-pill">{flows.length}</span></h2>
              </div>
              <button className="small-link" type="button" onClick={() => setPage('examples')}>Need an idea? <span>Browse examples →</span></button>
            </div>

            {flows.length > 0 ? (
              <div className="flow-grid">
                {flows.map((flow, index) => {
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
                <h3>Your next big thing starts small.</h3>
                <p>Make your first flow from scratch, or borrow a little inspiration from the examples.</p>
                <div className="empty-actions">
                  <button className="primary-button" type="button" onClick={() => startFlow(createFlow())}>Create my first flow <span>↗</span></button>
                  <button className="text-button" type="button" onClick={() => setPage('examples')}>Explore examples</button>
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
                    <article className="flow-chunk" key={chunk.id}>
                      <div className={`chunk-card chunk-tone-${chunkIndex % 5}`}>
                        <div className="chunk-header">
                          <span className="chunk-number">{String(chunkIndex + 1).padStart(2, '0')}</span>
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
                          <button className="chunk-delete" type="button" aria-label={`Delete ${chunk.title || 'chunk'}`} onClick={() => updateFlow((flow) => ({ ...flow, blocks: flow.blocks.filter((item) => item.id !== chunk.id) }))}>×</button>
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
                            <div className="step-row" key={step.id}>
                              <span className={`step-connector ${step.type === 'finish' ? 'terminal' : ''}`} aria-hidden="true" />
                              <article className={`step-card step-${step.type} ${step.done ? 'is-done' : ''}`}>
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
