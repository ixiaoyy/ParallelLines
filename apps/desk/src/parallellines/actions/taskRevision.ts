import { executePlan, type Available, type Execution, type Inputs, type Plan } from './actionPlan'

/** 旧材料的语义归纳不能重放。按行处理才可只换材料，始终复核来源可用性和书签授权。 */
export function canReapply(plan: Plan, available: Available) {
  let lines = false
  for (const [op] of plan.steps) {
    if (op === 'lines') lines = true
    if (op === 'extract' || op === 'previous' || (op === 'bookmarks' && !available.bookmarks) ||
      (op === 'games' && !available.games) || (op === 'tools' && !available.tools)) return false
  }
  return lines && available.material.length > 0
}

/** 原计划只提供步骤和引用；换件重算从当前授权重新取数，既不借用旧来源，也不回退到模型。 */
export function reapply(plan: Plan, available: Available, input: Inputs) {
  if (!canReapply(plan, available)) return
  const answer = executePlan(JSON.stringify(plan), available, input)
  if ('product' in answer) return answer
}

/** 追问只带操作名；不把可能夹带上次材料的筛选参数、上一版答案或用户数据发给模型。 */
export function previousSteps(base: Execution): unknown[][] {
  return base.plan.steps.map(step => [step[0]])
}
