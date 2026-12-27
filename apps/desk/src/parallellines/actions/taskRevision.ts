import { executePlan, type Available, type Execution, type Inputs, type Plan } from './actionPlan'

/** 任务仅在当前弹窗内保留。目标和模型输出不等于可以跨材料保存的程序。 */
export type TaskVersion = Execution & {
  id: number
  goal: string
  material: string
  bookmarks: boolean
  shareText: boolean
}

/** 旧材料的语义归纳不能重放。按行处理才可只换材料，始终复核来源可用性和书签授权。 */
export function canReapply(plan: Plan, available: Available) {
  let lines = false
  for (const [op] of plan.steps) {
    if (op === 'lines') lines = true
    if (op === 'extract' || (op === 'bookmarks' && !available.bookmarks) ||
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

/** 从曾外发的材料生成的规则，即使已经在本机换件重跑，也不回传可能夹带原文的筛选参数。 */
export function previousSteps(base: TaskVersion): unknown[][] {
  return base.plan.steps.map(step => base.shareText || step[0] === 'extract' ? [step[0]] : step)
}
