import { toolboxUrl } from '../../shortcutCatalog'

/** 只进入求职者自查工具，不传原文或跳转到受限的简历编辑服务。 */
export function parseResumeFitTask(input: string) {
  const text = input.normalize('NFKC').trim()
  if (!/简历|履历|resume|CV\b/i.test(text) || !/岗位|职位|招聘要求|JD\b/i.test(text) ||
      !/匹配|符合|自查|比对|对比|核对|差距|差什么|缺什么|对照/.test(text) ||
      /怎么|如何|教程|推荐|为什么|工具/.test(text)) return null
  const title = '简历与岗位自查'
  if (input.length > 200 || /[\r\n\t]|批量|筛选|候选人|排名|打分|录用|自动投递|发送|改写|润色|编造/.test(text)) {
    return { tool:'resumeFit',title,kind:'clarify',
      message:'工具只支持求职者核对自己的简历和岗位要求，不批量评估、打分、编写经历或投递。请把原文放在工具箱里。' } as const
  }
  return { tool:'resumeFit', title, kind:'ready', href:new URL('office/resume-fit',toolboxUrl).href,
    detail:'先找简历原文，再逐项确认已体现和待补充的岗位要求。' } as const
}
