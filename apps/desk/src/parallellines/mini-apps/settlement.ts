import type { Expense, Trip } from './model'

/** 在选定原始账目上重算。余分按本笔参与人名单顺序分配，避免累计差额。 */
export function settle(data: Trip, day: string) {
  const rows = data.expenses.filter(expense => !day || expense.day === day)
  const accounts = data.names.map((name, id) => ({ id, name, paid: 0, share: 0, balance: 0 }))
  let total = 0
  for (const row of rows) {
    total += row.cents
    accounts[row.payer].paid += row.cents
    const quotient = Math.floor(row.cents / row.members.length)
    const remainder = row.cents % row.members.length
    row.members.forEach((member, index) => {
      accounts[member].share += quotient + (index < remainder ? 1 : 0)
    })
  }
  for (const account of accounts) account.balance = account.paid - account.share
  const creditors = accounts.filter(a => a.balance > 0).map(a => ({ ...a }))
  const debtors = accounts.filter(a => a.balance < 0).map(a => ({ ...a }))
  const transfers: { from: string; to: string; cents: number }[] = []
  let left = 0, right = 0
  // 每次至少结清一人，只输出应付方向及金额，不发起真实转账。
  while (left < debtors.length && right < creditors.length) {
    const from = debtors[left], to = creditors[right]
    const cents = Math.min(-from.balance, to.balance)
    transfers.push({ from: from.name, to: to.name, cents })
    from.balance += cents
    to.balance -= cents
    if (!from.balance) left++
    if (!to.balance) right++
  }
  return { rows, accounts, transfers, total }
}

export function memberLocked(rows: Expense[], index: number) {
  return rows.some(row => row.payer === index || row.members.includes(index))
}
