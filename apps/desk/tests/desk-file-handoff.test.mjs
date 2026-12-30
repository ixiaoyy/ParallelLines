import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileVersions, listVersions } from '../src/parallellines/actions/fileVersions.ts'

test('只带所点版本的同批前序，不带其他分支、同名新批、临时链接和多余字段',()=>{
  const versions=fileVersions()
  const file=()=>new File(['fixture'],'同名.csv')
  const source=file()
  const produce=(input,summary)=>versions.record({files:[input],last:file(),messages:['用户：'+summary],summary,pending:{}})
  try{
    const original=produce(source,'第一版')
    produce(source,'不要交给新窗口')
    versions.restore('回到第1版')
    const revised=produce(source,'从最初修改')
    produce(file(),'另一批')
    assert.deepEqual(versions.branch().chain.map(item=>item.version),[4])
    const sent=versions.branch(revised)
    assert.deepEqual(sent.chain.map(item=>item.version),[1,3])
    assert.equal(sent.files[0],source)
    assert.doesNotMatch(JSON.stringify(sent),/blob:|pending|不要交给新窗口|另一批/)
    assert.equal(versions.branch({...original}),null)
    assert.deepEqual(versions.branch(original).chain.map(item=>item.version),[1])
  }finally{versions.clear()}
})

/** 两行同名材料按原位置追溯，待办仅属于生成时的那一次执行。 */
function execution(title,format='list'){
  const items=[1,3].map(n=>({title:'交付',source:'material',url:'',evidence:['第 '+n+' 行：交付']}))
  return {
    product:{title,format,sections:[{name:'事项',items}],trace:[{label:'逐行读取补充材料',count:2}],
      todo:{items,start:'2027-01-04',time:'09:00',interval:1}},
    plan:{title,format,steps:[['lines']],sections:[['事项',1]],todo:[1,'2027-01-04','09:00',1],end:true},
  }
}

test('回退清单保留重复项、来源和追问，不恢复待办写入；分支沿实际父版回退',()=>{
  const lists=listVersions()
  assert.equal(lists.record(execution('原始')),1)
  assert.equal(lists.record(execution('修订')),2)
  const restored=lists.restore('回到第一版清单，导出 PDF')
  assert.equal(restored.index,1)
  assert.equal(restored.tail,'导出 PDF')
  assert.equal(restored.item.product.title,'原始')
  assert.deepEqual(restored.item.product.sections,execution('原始').product.sections)
  assert.equal(restored.item.product.todo,undefined)
  assert.equal(restored.item.plan.todo,null)
  assert.equal(lists.record(execution('从原始调整')),3)
  assert.equal(lists.restore('回到上一版清单').index,1)
  assert.equal(lists.restore('切回第二版清单').item.product.title,'修订')
  assert.deepEqual(lists.restore('回到第9版清单'),{text:'找不到这版清单。当前是第 2 版，共 3 版。'})
  lists.clear()
  assert.deepEqual(lists.restore('回到第一版清单'),{text:'这次对话还没有可恢复的清单。'})
})

test('文档不占清单编号，未明确清单上下文时省略名称的回退留给文件',()=>{
  const lists=listVersions()
  assert.equal(lists.record(execution('原始')),1)
  for(const format of ['word','pdf']) assert.equal(lists.record(execution('另存',format)),undefined)
  assert.equal(lists.record(execution('修改')),2)
  assert.equal(lists.restore('回到第1版'),undefined)
  assert.equal(lists.restore('不要回到第一版清单',true),undefined)
  assert.equal(lists.restore('回到第1版',true).item.product.title,'原始')
})
