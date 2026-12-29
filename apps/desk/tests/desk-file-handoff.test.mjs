import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileVersions } from '../src/parallellines/actions/fileVersions.ts'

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
