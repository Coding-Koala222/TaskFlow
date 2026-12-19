import applyForGradSchool from './apply-for-grad-school.json'
import weekendPlan from './plan-a-weekend.json'
import studyPlan from './study-for-a-test.json'
import { isFlowExample, type FlowExample } from '../domain/taskflow'

const parseExample = (value: unknown): FlowExample => {
  if (!isFlowExample(value)) {
    throw new Error('An example flow has an invalid format.')
  }
  return value
}

export const flowExamples = [parseExample(studyPlan), parseExample(weekendPlan), parseExample(applyForGradSchool)]
