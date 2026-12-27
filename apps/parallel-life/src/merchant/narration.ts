import { identities, type RecordEntry, type Trade } from "./journey";

/** 只传固定职业和已发生的游戏事实，不带卡片姓名、原作、照片、外链或前次模型回复。 */
export function narratorPrompt(trade: Trade, turn: RecordEntry): string {
  return "为原创故事《雾港灯商》补一段第二人称中文旁白，80–140 字。只描写已经发生的这段经历，" +
    "可描述港口、市场或与船工潮生的对话，不编造下一步、资产变化、交易、胜负、玩法指令或新任务。" +
    '只返回 JSON 对象 {"passage":"一段旁白"}，不要其它字段或标记。事实：\n' +
    JSON.stringify({
      职业: identities[trade].label, 游戏日: turn.day, 地点: turn.place, 选择: turn.decision,
      结果: turn.event, 银角: turn.after.money, 库存: turn.after.lamps, 已点灯桩: turn.after.lit, 信任: turn.after.trust,
    });
}
