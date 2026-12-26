import { utils,write } from 'xlsx'
import { catalogSheets,productIssues,type ProductReview } from './productReview'

/** 只导出核对后的字符串和所用依据。货号、条码、价格与公式样式的文字不转换成 Excel 公式或数值。 */
export function makeProductWorkbook(rows:ProductReview[]) {
  if(!rows.length || Object.keys(productIssues(rows)).length)throw new Error('product_review_required')
  const tabs=catalogSheets(rows)
  const book=utils.book_new()
  utils.book_append_sheet(book,utils.aoa_to_sheet(tabs.data),'商品资料')
  utils.book_append_sheet(book,utils.aoa_to_sheet(tabs.audit),'字段依据')
  const data=write(book,{type:'array',bookType:'xlsx',compression:true}) as ArrayBuffer
  return new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
