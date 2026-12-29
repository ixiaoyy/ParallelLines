/** 仅推导目录元数据条件。输入是核对过的要求，不接收目录索引或句柄。 */
export function folderPrompt(query:string) {
  return [
    '只生成单个 JSON 对象，为本机筛选文件，省略不需要的字段，不输出代码或解释。',
    '可选字段 types(小写扩展名数组：xlsx,csv,txt,docx,pdf,jpg,jpeg,png,webp,json)，include(文件名需同时包含的词数组)，exclude(名称排除词数组)，directory(子目录名)，days(最近修改天数)，minMB(大于)，maxMB(小于)，sort(name/nameDesc/recent/oldest/largest/smallest)，limit(排序后取前几项)。',
    '【本机数字】代表本机词，请原样放入对应字符串；不要猜测文件名。业务日期不是修改日期，不能完整表达时返回 null。',
    JSON.stringify({query}),
  ].join('\n')
}

/** 在结算请求内排除非对象和代码，具体条件由文件中心再次按白名单验参。 */
export function parseFolderPlan(raw:string) {
  const plan=JSON.parse(raw.trim())
  if (!plan || typeof plan!=='object' || Array.isArray(plan) || !Object.keys(plan).length ||
      Object.keys(plan).some(k=>!['types','include','exclude','directory','days','minMB','maxMB','sort','limit'].includes(k)))
    throw new Error('invalid_filter')
  return plan
}
