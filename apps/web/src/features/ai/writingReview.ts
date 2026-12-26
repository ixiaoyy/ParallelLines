import { articleLineFilter } from "@/features/posts/articleFormatting";

type Paragraph = { line:number; text:string };
type Correction = Paragraph & { at:number; after:string };

/** 按原行号检查，不重排换行或裁掉尾部空格。代码、卡片、链接和附件不作为模型候选。 */
export function inspectWriting(body:string) {
  const paragraphs:Paragraph[]=[];
  const spacing:Correction[]=[];
  const long:number[]=[], repeated:number[]=[];
  const editable=articleLineFilter();
  let offset=0, previous="";
  for (const [index,text] of body.split("\n").entries()) {
    const line=index+1;
    const start=offset;
    offset+=text.length+1;
    if (!editable(text) || /^(?:\s|>|\||:::)|[\r<>`@\[\]]|:\/\/|www\.|\/api\/|\/uploads\//i.test(text)) {
      previous="";
      continue;
    }
    // 单井号可能是话题，横线可能是负号或分隔线；不替作者猜测。
    const marker=/^(#{2,6}|-)(?=[\p{Script=Han}a-z])/iu.exec(text)?.[1];
    if (marker) {
      const n=marker.length;
      spacing.push({line,text,at:start+n,after:marker+" "+text.slice(n)});
    }
    const plain=text.trim();
    if (!plain) continue;
    if (plain===previous) repeated.push(line);
    previous=plain;
    if (plain.length>240) long.push(line);
    if (!marker && plain.length>=4 && plain.length<=1200) paragraphs.push({line,text:plain});
  }
  return {paragraphs,spacing,long,repeated};
}
