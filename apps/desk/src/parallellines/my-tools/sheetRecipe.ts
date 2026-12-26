/** 两站固定的 v1 规则合同。字段名是配置，不接收文件名、单元格、输出或任意执行描述。 */
export type SheetRecipe = {
  type: 'pingx-excel-merge-v1';
  slots: { from: string[]; to: string[] }[];
  key: string;
  trim: boolean;
  conflict: 'ask' | 'first' | 'last' | 'all';
};

/** 接收方复核现有 Excel 入口能执行的配置，拒绝附带数据或未知步骤。 */
export function readSheetRecipe(value: unknown): SheetRecipe | null {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 5) return null;
  const data = value as Record<string, unknown>;
  if (data.type !== 'pingx-excel-merge-v1' || typeof data.key !== 'string' || typeof data.trim !== 'boolean' ||
      typeof data.conflict !== 'string' || !['ask','first','last','all'].includes(data.conflict) || !Array.isArray(data.slots) ||
      !data.slots.length || data.slots.length > 20) return null;
  const labels = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.length <= 100 &&
    new Set(v).size === v.length && v.every(name => typeof name === 'string' && !!name.trim() &&
      name.length <= 160 && name === name.trim() && !/[\x00-\x1f\x7f]/.test(name));
  const from = new Set<string>();
  const to = new Set<string>();
  const slots: SheetRecipe['slots'] = [];
  for (const slot of data.slots as unknown[]) {
    if (!slot || typeof slot !== 'object' || Object.keys(slot).length !== 2) return null;
    const { from: headers, to: mapping } = slot as Record<string, unknown>;
    if (!labels(headers) || !labels(mapping) || headers.length !== mapping.length) return null;
    headers.forEach(label => from.add(label));
    mapping.forEach(label => to.add(label));
    slots.push({ from: headers.slice(), to: mapping.slice() });
  }
  if (from.size > 100 || [...to].some(label => !from.has(label)) || (data.key && !to.has(data.key))) return null;
  const recipe: SheetRecipe = {
    type: 'pingx-excel-merge-v1', slots, key: data.key, trim: data.trim,
    conflict: data.conflict as SheetRecipe['conflict']
  };
  return new TextEncoder().encode(JSON.stringify(recipe)).length <= 144 * 1024 ? recipe : null;
}
