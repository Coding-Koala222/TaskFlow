export const STEP_TYPES = ['start', 'focus', 'note', 'break', 'finish'] as const

export type StepType = (typeof STEP_TYPES)[number]
export type FlowCategory = 'school' | 'personal' | 'home'

export type FlowFolder = {
  id: string
  name: string
}

export type FlowStep = {
  id: string
  type: StepType
  title: string
  details: string
  location?: string
  minutes: number
  done: boolean
}

export type FlowChunk = {
  id: string
  title: string
  outcome: string
  steps: FlowStep[]
}

export type Taskflow = {
  id: string
  title: string
  goal: string
  description: string
  category: FlowCategory
  blocks: FlowChunk[]
}

export type FlowExample = Taskflow & {
  icon: string
  summary: string
}

export const STEP_LABELS: Record<StepType, string> = {
  start: 'Start',
  focus: 'Action',
  note: 'Note',
  break: 'Break',
  finish: 'Finish / End',
}

export const STEP_TEMPLATES: Record<StepType, Omit<FlowStep, 'id' | 'done' | 'type' | 'location'>> = {
  start: { title: 'Set up your space', details: 'Gather what you need and clear a little room to begin.', minutes: 0 },
  focus: { title: 'Work on one small piece', details: 'Choose one action you can finish in a short session.', minutes: 15 },
  note: { title: 'Write a quick note', details: 'Capture a thought, reminder, or question for later.', minutes: 5 },
  break: { title: 'Take a short reset break', details: 'Stretch, get some water, and rest your eyes.', minutes: 5 },
  finish: { title: 'Mark this chunk finished', details: 'Check this off when the chunk is truly complete.', minutes: 0 },
}

export type StepIdea = {
  id: string
  label: string
  title: string
  details: string
  minutes: number
}

export const STEP_IDEAS: StepIdea[] = [
  { id: 'read-section', label: 'Read a section', title: 'Read one section', details: 'Choose one page, section, or short reading.', minutes: 15 },
  { id: 'practice-problems', label: 'Practice problems', title: 'Try a few practice problems', details: 'Work through a small set and mark questions to revisit.', minutes: 20 },
  { id: 'draft-sentences', label: 'Draft a few sentences', title: 'Draft a few sentences', details: 'Start with a rough version; it does not need to be perfect.', minutes: 15 },
  { id: 'review-notes', label: 'Review notes', title: 'Review your notes', details: 'Highlight what you understand and what you want to revisit.', minutes: 15 },
]

export const CATEGORY_LABELS: Record<FlowCategory, string> = {
  school: 'School',
  personal: 'Personal',
  home: 'Home',
}

export const createId = () => crypto.randomUUID()

export const createStep = (type: StepType = 'focus'): FlowStep => ({
  id: createId(),
  type,
  ...STEP_TEMPLATES[type],
  location: '',
  done: false,
})

export const createStepFromIdea = (idea: StepIdea): FlowStep => ({
  ...createStep('focus'),
  title: idea.title,
  details: idea.details,
  minutes: idea.minutes,
})

export const changeStepTemplate = (step: FlowStep, type: StepType): FlowStep => {
  const previous = STEP_TEMPLATES[step.type]
  const next = STEP_TEMPLATES[type]
  return {
    ...step,
    type,
    title: !step.title || step.title === previous.title ? next.title : step.title,
    details: !step.details || step.details === previous.details ? next.details : step.details,
    minutes: step.minutes === previous.minutes ? next.minutes : step.minutes,
  }
}

export const createChunk = (number: number): FlowChunk => ({
  id: createId(),
  title: `New chunk ${number}`,
  outcome: '',
  steps: [createStep('start'), createStep('focus'), createStep('break'), createStep('focus'), createStep('finish')],
})

export const createFlow = (): Taskflow => ({
  id: createId(),
  title: 'Untitled flow',
  goal: '',
  description: '',
  category: 'personal',
  blocks: [{
    id: createId(),
    title: 'New chunk 1',
    outcome: '',
    steps: [createStep('start'), createStep('focus'), createStep('break'), createStep('focus'), createStep('finish')],
  }],
})

export const copyExample = (example: FlowExample): Taskflow => ({
  ...example,
  id: createId(),
  blocks: example.blocks.map((block) => ({
    ...block,
    id: createId(),
    steps: block.steps.map((step) => ({ ...step, id: createId() })),
  })),
})

export const getChunkProgress = (chunk: FlowChunk) => {
  const steps = chunk.steps.filter((step) => step.type !== 'start')
  const completed = steps.filter((step) => step.done).length
  return {
    completed,
    total: steps.length,
    percent: steps.length ? Math.round((completed / steps.length) * 100) : 0,
    isComplete: steps.length > 0 && completed === steps.length,
  }
}

export const getFlowProgress = (flow: Taskflow) => {
  const completed = flow.blocks.filter((chunk) => getChunkProgress(chunk).isComplete).length
  const total = flow.blocks.length
  return {
    completed,
    total,
    percent: total ? Math.round((completed / total) * 100) : 0,
    isComplete: total > 0 && completed === total,
  }
}

export function isTaskflow(value: unknown): value is Taskflow {
  if (!value || typeof value !== 'object') return false
  const flow = value as Partial<Taskflow>
  return (
    typeof flow.id === 'string' &&
    typeof flow.title === 'string' &&
    typeof flow.goal === 'string' &&
    typeof flow.description === 'string' &&
    ['school', 'personal', 'home'].includes(flow.category ?? '') &&
    Array.isArray(flow.blocks) &&
    flow.blocks.every(
      (block) =>
        block &&
        typeof block.id === 'string' &&
        typeof block.title === 'string' &&
        typeof block.outcome === 'string' &&
        Array.isArray(block.steps) &&
        block.steps.every(
          (step) =>
            step &&
            typeof step.id === 'string' &&
            STEP_TYPES.includes(step.type) &&
            typeof step.title === 'string' &&
            typeof step.details === 'string' &&
            (step.location === undefined || typeof step.location === 'string') &&
            typeof step.minutes === 'number' &&
            typeof step.done === 'boolean',
        ),
    )
  )
}

const LEGACY_STEP_TYPE_MAP: Record<string, StepType> = {
  read: 'focus',
  write: 'focus',
  practice: 'focus',
  research: 'focus',
  review: 'focus',
  organize: 'focus',
  watch: 'focus',
}

export function normalizeTaskflow(value: unknown): Taskflow | null {
  if (!value || typeof value !== 'object') return null
  const savedFlow = value as Record<string, unknown>
  if (!Array.isArray(savedFlow.blocks)) return null

  const blocks = savedFlow.blocks.map((blockValue) => {
    if (!blockValue || typeof blockValue !== 'object') return blockValue
    const savedBlock = blockValue as Record<string, unknown>
    if (!Array.isArray(savedBlock.steps)) return blockValue
    const steps = savedBlock.steps.map((stepValue) => {
      if (!stepValue || typeof stepValue !== 'object') return stepValue
      const savedStep = stepValue as Record<string, unknown>
      if (typeof savedStep.type !== 'string') return stepValue
      return {
        ...savedStep,
        type: LEGACY_STEP_TYPE_MAP[savedStep.type] ?? savedStep.type,
        location: typeof savedStep.location === 'string' ? savedStep.location : '',
      }
    })
    return { ...savedBlock, steps }
  })

  const normalized = {
    ...savedFlow,
    goal: typeof savedFlow.goal === 'string' ? savedFlow.goal : '',
    blocks,
  }
  return isTaskflow(normalized) ? normalized : null
}

export function isFlowExample(value: unknown): value is FlowExample {
  return (
    isTaskflow(value) &&
    typeof (value as FlowExample).icon === 'string' &&
    typeof (value as FlowExample).summary === 'string'
  )
}
