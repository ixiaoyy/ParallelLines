/** 这里只判断缺不缺附件。具体工具、格式、列名和执行顺序均由同一个文件中心处理。 */
export function expectsFiles(value: string): 'pdf' | 'tables' | undefined {
  const text = value.normalize('NFKC').toLowerCase().replace(/\s/g, '')
  if (/如何|怎样|怎么|为什么|介绍|教程|工具|方法|不用|别把|不要/.test(text)) return
  if (/(?:转换?|生成|合成|导出|另存)(?:成|为)?(?:一份|一个|1份|1个)?pdf/.test(text) ||
    /^convert(?:the|these|this)?(?:images?|files?|documents?)?topdf[.!]*$/.test(text)) return 'pdf'
  if (/(?:按|按照|用|根据|以).+(?:核对|比对|对比|检查|查看|比较).+/.test(text) &&
      /文件|两表|表格|表中|匹配|关联|对齐|一致|核对|差异|有没有问题/.test(text)) return 'tables'
}
