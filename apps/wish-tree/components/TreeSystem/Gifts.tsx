import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Html, useTexture } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { generateTreeAttributes } from '../../utils/geometry';
import { TREE_CONFIG, COLORS, EXAMPLE_PHOTO_FILES } from '../../constants';
import { useStore } from '../../store';

const LANDMARKS = [
  { resting: [-1.8, -1.5, 2.9], scattered: [-1.2, 0.35, 1.4], color: '#bb233a' },
  { resting: [1.4, 1.4, 2.05], scattered: [1.15, 0.8, 1.65], color: '#1f538e' },
  { resting: [2.15, -3.2, 2.85], scattered: [2.2, -0.6, 1.5], color: '#15803d' },
  { resting: [-2.6, -4.4, 2.65], scattered: [-2.4, -1.1, 1.45], color: '#d97706' },
] as const;
const GIFTS = [
  'wish', 'love', 'jack', 'wish', 'candy', 'bless', 'wish', 'snowman',
  'wish', 'bell', 'love', 'wish', 'star', 'bless', 'pine', 'wish', 'wreath',
] as const;
const BASE_PILE_COUNT = 22;
const featuredPhotos = EXAMPLE_PHOTO_FILES.map(file => `${import.meta.env.BASE_URL}static/examples/${file}`);
type Kind = typeof GIFTS[number];
const GIFT_PICK_DISTANCE = 58;
const CLICK_SLOP = 8;
const SPARKS = 7;

/** 按同类型槽位的累计出现序号取文案，确保多槽位同类信件不重样。 */
function variantForKind(index: number, target: Kind): number {
  let count = 0;
  for (let i = 0; i < index; i++) {
    if (GIFTS[i % GIFTS.length] === target) count++;
  }
  return count;
}
const LOVE_NOTES = [
  ['圣诞只想要两样：\n一场雪，和你。', 'My Christmas list is short:\na little snow, and you beside me.'],
  ['可可煮了两杯。\n另一杯，你愿意来喝吗？', 'I made two mugs of cocoa.\nWant to come over for yours?'],
  ['有件事想赶在铃响前告诉你：\n我喜欢你。', 'Before the bells ring, there is something I want to say:\nI like you.'],
  ['明年的第一场雪，\n也给我留个你身边的位置吧。', 'When the first snow falls next year, save me a place beside you.'],
  ['冬天的风有点冷，\n但想到你的时候，口袋里就像揣了暖炉。', 'The winter wind is chilly, yet thinking of you feels like a pocket warmer.'],
  ['如果圣诞老人问我想要什么，\n我会把你的名字写满整张纸。', 'If Santa asks what I want, I will fill the whole page with your name.'],
  ['树上的彩灯一闪一闪，\n像我每次见到你时藏不住的心跳。', 'The fairy lights blink just like my heart whenever I see you.'],
  ['今晚的月色和雪都很温柔，\n但都不及你抬头笑的那一下。', 'Tonight the moon and snow are gentle, yet nothing beats your smile.'],
  ['想和你一起从这棵圣诞树下，\n慢慢走到下一个春天。', 'I want to walk from beneath this Christmas tree all the way into spring with you.'],
  ['把围巾分你一半，\n剩下的冷风就都吹不到我们啦。', 'Take half of my scarf so the winter breeze cannot reach either of us.'],
] as const;
const TREE_MAIL = [
  ['今晚不急着赶路。\n把手烤暖，再去看雪。', 'No hurry tonight.\nWarm your hands before you go out into the snow.'],
  ['给你留了一块姜饼。\n缺的那个角，是驯鹿先尝了。', 'I saved you a gingerbread cookie.\nThe reindeer got to one corner first.'],
  ['铃铛响三声的时候，\n把今年的不开心全都放走吧。', 'When the bell rings three times, let every worry from this year drift away.'],
  ['松针上落了一层细雪，\n明天出门记得踩出最好看的脚印。', 'Fine snow dusted the pine needles—leave the prettiest footprints tomorrow.'],
  ['壁炉里的柴火噼啪作响，\n替你守着一整夜的好梦。', 'Crackling logs in the hearth are keeping watch over your dreams tonight.'],
  ['驯鹿车队刚刚飞过屋顶，\n把一大把星光撒进了你的窗台。', 'The reindeer sleigh just crossed the roof and scattered starlight on your sill.'],
  ['这一年辛苦啦，\n今晚只管拆礼物、听歌、吃甜点。', 'You worked hard this year—tonight is just for gifts, songs, and sweets.'],
  ['热红酒和肉桂的香气飘过来了，\n愿你被稳稳接住、被好好偏爱。', 'Cinnamon and mulled spice fill the air—may you feel held and cherished.'],
  ['把这封信折好放进口袋，\n降温的日子里也能翻出一点暖意。', 'Fold this note into your pocket for a spark of warmth on frosty days.'],
  ['祝你在这个冬天，\n遇见意料之外的惊喜和久违的轻松。', 'May this winter bring unexpected delights and a long-awaited exhale.'],
  ['邮差猫头鹰飞过三片雪林，\n只为把这句“平安喜乐”准时送到你手里。', 'A postman owl crossed three snowy woods to deliver peace and joy on time.'],
  ['如果今晚窗外没有下雪，\n就把树上这些亮晶晶的雪花算作你的。', 'If no snow falls outside tonight, count every sparkling flake on this tree as yours.'],
  ['刚出炉的苹果派还冒着热气，\n记得先许个愿再切第一块。', 'Fresh apple pie is still steaming—make a wish before cutting the first slice.'],
  ['冬天之所以迷人，\n是因为所有微小的光都显得格外明亮。', 'Winter is magical because every tiny light shines twice as bright.'],
  ['你的名字被悄悄写在了今年的好运名单最前面。', 'Your name was quietly written at the very top of this year’s good-luck list.'],
  ['别担心还没完成的计划，\n圣诞夜允许一切暂停，只负责开心。', 'Forget unfinished plans—Christmas Eve pauses everything except joy.'],
  ['北极星今晚格外亮，\n听说它正在给认真生活的人发徽章。', 'The North Star is extra bright tonight, handing out badges to those who tried their best.'],
  ['热牛奶上浮着一颗棉花糖，\n甜度刚刚好，就像你值得拥有的日子。', 'A marshmallow floats on warm milk—just the right sweetness for your days ahead.'],
  ['雪橇铃声经过街角时，\n掉下来一颗专门属于你的许愿星。', 'As sleigh bells passed the corner, a wishing star dropped just for you.'],
  ['把毛绒袜子挂好吧，\n里面装不下太多东西，但一定装得下好消息。', 'Hang up a cozy stocking—it may be small, yet it always holds good news.'],
  ['感谢你今年没有放弃自己，\n哪怕走得慢一点，也已经走出很远了。', 'Thank you for not giving up this year—even slow steps have carried you far.'],
  ['圣诞老人的地图上，\n你所在的那盏灯被标成了最温暖的金色。', 'On Santa’s map, the lamp beside you is marked in the warmest gold.'],
  ['窗玻璃起雾的时候，\n画一颗小星星，明天醒来好运会顺着星光进来。', 'Draw a tiny star on the frosted window; tomorrow luck will follow its glow inside.'],
  ['这一封从松林深处寄来：\n愿你的冬天有风也有遮挡，有雪也有暖炉。', 'Sent from deep in the pine woods: may your winter have shelter from wind and a warm hearth.'],
  ['烤栗子摊的阿姨多塞了两颗进纸袋，\n就像生活偶尔藏起来的温柔彩蛋。', 'Two extra roasted chestnuts in the bag—just like life’s hidden gentle surprises.'],
  ['今晚的音乐盒会一直转，\n转走疲惫，转来一整年的好睡眠。', 'Tonight’s music box keeps turning—spinning away fatigue and bringing restful nights.'],
  ['别忘了给自己买一份小礼物，\n你也是今年最值得被犒劳的人。', 'Don’t forget a small gift for yourself—you deserve celebrating this year too.'],
  ['雪人戴上了新围巾，\n拜托我转告你：明天出门也要笑一笑。', 'The snowman put on a new scarf and asked me to remind you to smile tomorrow.'],
  ['所有看似绕远的路，\n说不定都在把你带向更美的圣诞集市。', 'Every detour might just be leading you toward an even prettier Christmas market.'],
  ['茶壶噗噗冒白气，\n愿你心里那点小烦恼也跟着散成云朵。', 'As the kettle puffs steam, may every tiny worry drift away like a cloud.'],
  ['这封信没有署名，\n因为全世界的冬日善意都在替它落款。', 'This letter is unsigned because all the kindness of winter signs it together.'],
  ['树顶的星星晃了一下，\n是在向刚刚点开这只礼盒的你打招呼。', 'The star atop the tree just winked to say hello to you for opening this box.'],
  ['把今年最喜欢的一个瞬间收藏起来，\n它会在明年的冬天继续发光。', 'Tuck away your favorite moment from this year—it will glow again next winter.'],
  ['愿你新的一年不必总是坚强，\n也能理直气壮地被偏爱、被照顾。', 'Next year, may you not always have to be strong, and feel freely cared for.'],
  ['平安夜的晚风很轻，\n替你把所有心愿都吹到了星星听得见的地方。', 'The Christmas Eve breeze is gentle, carrying your wishes right up to the stars.'],
  ['拆到这里辛苦啦！\n最后再塞给你一张“全年万事胜意”兑换券。', 'Thanks for unwrapping all the way here—here is a voucher for a wonderful year ahead.'],
] as const;
const BLESS_CARDS = [
  ['圣诞快乐！\n愿你被温柔、好运与爱意紧紧包围。', 'Merry Christmas!\nMay warmth, good fortune, and love wrap tightly around you.'],
  ['愿新的一年：\n所求皆如愿，所行化坦途。', 'For the year ahead:\nmay your wishes come true and every road stay smooth.'],
  ['星光落满树梢，\n祝你日子常甜，眼里总有光。', 'Starlight crowns the branches—may your days stay sweet and bright.'],
  ['把一整年的幸运打包进这只礼盒，\n签收即生效。', 'A full year of luck is packed inside this box—activated upon opening.'],
  ['愿你平安喜乐，\n哪怕在最冷的夜里也有热茶与明灯。', 'Wishing you peace and joy, with warm tea and bright lamps on the coldest nights.'],
  ['圣诞钟声敲响，\n愿所有等待都有回应，所有奔赴都不落空。', 'As Christmas bells chime, may every hope find its answer.'],
  ['送你一束冬日暖阳，\n照亮接下来每一个平凡又闪亮的日子。', 'Sending a beam of winter sun for every ordinary, shining day to come.'],
  ['愿你永远保有拆礼盒时的雀跃，\n和对明天的好奇心。', 'May you always keep the spark of unwrapping a gift and wonder for tomorrow.'],
  ['这一页写满祝福：\n健康、自在、丰盛、常乐。', 'This card is filled with wishes: health, freedom, abundance, and joy.'],
  ['圣诞快乐！\n愿此刻的雪花，替我捎去最真诚的问候。', 'Merry Christmas!\nMay tonight’s snowflakes carry my warmest greetings to you.'],
] as const;
type Letter = { kind: 'love' | 'mail' | 'bless'; zh: string; en: string } | { kind: 'wish'; id: number };

/** 共享盒身和玩具的固定造型；盒口留空，缎带只沿四面走，不穿过礼物。 */
function makeGiftParts() {
  const slab = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new THREE.BoxGeometry(w,h,d).translate(x,y,z);
  const shell = mergeGeometries([
    slab(.6,.5,.024,0,.25,.288), slab(.6,.5,.024,0,.25,-.288),
    slab(.024,.5,.552,-.288,.25,0), slab(.024,.5,.552,.288,.25,0),
    slab(.552,.025,.552,0,.0125,0),
  ]);
  const bands = mergeGeometries(Array.from({length:4}, (_,i) =>
    new THREE.PlaneGeometry(.12,.5).translate(0,.25,.301).rotateY(i * Math.PI / 2)));
  const lid = slab(.65,.15,.65,0,.075,.3);
  const lidBands = mergeGeometries([slab(.67,.155,.12,0,.075,.3),slab(.12,.157,.67,0,.075,.3)]);
  const outline = new THREE.Shape();
  for (let i=0;i<10;i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .115 : .235;
    if (i) outline.lineTo(r*Math.cos(a),r*Math.sin(a)); else outline.moveTo(0,r);
  }
  outline.closePath();
  const star = new THREE.ExtrudeGeometry(outline,{depth:.075,bevelSize:.015,bevelThickness:.016,bevelSegments:2}).center();
  const path = (points: number[][]) => new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
  const cane = new THREE.TubeGeometry(path([[-.09,0,0],[-.09,.20,0],[-.09,.35,0],[-.06,.425,0],[.015,.451,0],[.09,.415,0],[.103,.337,0]]),80,.04,16,false);
  const uv = cane.getAttribute('uv'), stripes = new Float32Array(uv.count*3);
  const red = new THREE.Color('#be233c'), cream = new THREE.Color('#fff4d9');
  for (let i=0;i<uv.count;i++) ((uv.getX(i)*5.4+uv.getY(i))%1 < .34 ? red : cream).toArray(stripes,i*3);
  cane.setAttribute('color',new THREE.BufferAttribute(stripes,3));
  const spring = new THREE.TubeGeometry(path(Array.from({length:73},(_,i)=>{
    const a=i/72*Math.PI*9; return [.068*Math.cos(a),i/72*.59,.068*Math.sin(a)];
  })),96,.013,8,false);
  const smile = new THREE.TubeGeometry(path([[-.061,.07,.125],[-.032,.047,.134],[0,.042,.138],[.034,.05,.134],[.058,.07,.125]]),14,.009,6,false);
  return {shell,bands,lid,lidBands,star,cane,spring,smile};
}
type Parts = ReturnType<typeof makeGiftParts>;

/** 木偶小丑的头、帽和领子装在同一弹簧顶端；表情朝开盒的人。 */
function JackHead({ parts }: { parts: Parts }) {
  return <>
    <mesh position={[0,.012,0]}><cylinderGeometry args={[.112,.064,.064,10]}/><meshStandardMaterial color="#148477"/></mesh>
    <mesh position={[0,.107,0]} scale={[1,.97,.91]}><sphereGeometry args={[.146,20,16]}/><meshStandardMaterial color="#ffe0ad" roughness={.68}/></mesh>
    {[-1,1].map(side=><group key={side}>
      <mesh position={[side*.136,.115,0]}><sphereGeometry args={[.048,12,10]}/><meshStandardMaterial color="#a53032"/></mesh>
      <mesh position={[side*.053,.142,.12]}><sphereGeometry args={[.016,10,8]}/><meshBasicMaterial color="#302532"/></mesh>
      <mesh position={[side*.09,.085,.096]} scale={[1,.72,.4]}><sphereGeometry args={[.027,10,8]}/><meshBasicMaterial color="#f39482"/></mesh>
    </group>)}
    <mesh position={[0,.104,.144]}><sphereGeometry args={[.043,16,12]}/><meshStandardMaterial color="#d23230" roughness={.28}/></mesh>
    <mesh geometry={parts.smile}><meshBasicMaterial color="#903a3a"/></mesh>
    <group position={[-.018,.221,0]} rotation={[0,0,.24]}>
      <mesh position={[0,.094,0]}><coneGeometry args={[.11,.21,14]}/><meshStandardMaterial color="#b92a42"/></mesh>
      <mesh position={[0,.012,0]}><cylinderGeometry args={[.107,.117,.027,16]}/><meshStandardMaterial color="#eabb54"/></mesh>
      <mesh position={[0,.207,0]}><sphereGeometry args={[.035,12,8]}/><meshStandardMaterial color="#ffcf71"/></mesh>
    </group>
  </>;
}

/** 非文字礼物都在盒内生成；糖杖有螺旋糖纹，雪人/铃铛/花环/小树各有造型。 */
function Keepsake({kind,parts}:{kind:Kind;parts:Parts}) {
  if (kind==='candy') return <mesh geometry={parts.cane} rotation={[0,0,-.16]}><meshStandardMaterial vertexColors roughness={.32}/></mesh>;
  if (kind==='star') return <mesh geometry={parts.star} position={[0,.19,0]}><meshStandardMaterial color="#ffcb60" metalness={.38} roughness={.28} emissive="#a64a08" emissiveIntensity={.3}/></mesh>;
  if (kind==='snowman') return <>
    <mesh position={[0,.13,0]}><sphereGeometry args={[.145,16,14]}/><meshStandardMaterial color="#f8fafc" roughness={.55}/></mesh>
    <mesh position={[0,.32,0]}><sphereGeometry args={[.102,16,14]}/><meshStandardMaterial color="#ffffff" roughness={.5}/></mesh>
    <mesh position={[0,.235,0]}><torusGeometry args={[.095,.024,10,18]}/><meshStandardMaterial color="#c82333" roughness={.5}/></mesh>
    <mesh position={[.06,.185,.085]} rotation={[.2,0,-.35]}><boxGeometry args={[.035,.11,.02]}/><meshStandardMaterial color="#c82333" roughness={.5}/></mesh>
    <mesh position={[0,.32,.115]} rotation={[Math.PI/2,0,0]}><coneGeometry args={[.022,.085,10]}/><meshStandardMaterial color="#f97316" roughness={.45}/></mesh>
    {[-1,1].map(s=><mesh key={s} position={[s*.036,.345,.088]}><sphereGeometry args={[.013,8,8]}/><meshBasicMaterial color="#1f2937"/></mesh>)}
    <mesh position={[0,.415,0]}><cylinderGeometry args={[.095,.095,.018,16]}/><meshStandardMaterial color="#1f2937" roughness={.6}/></mesh>
    <mesh position={[0,.475,0]}><cylinderGeometry args={[.065,.068,.11,16]}/><meshStandardMaterial color="#1f2937" roughness={.6}/></mesh>
    <mesh position={[0,.432,0]}><cylinderGeometry args={[.069,.069,.02,16]}/><meshStandardMaterial color="#d97706" roughness={.4}/></mesh>
  </>;
  if (kind==='bell') return <>
    <mesh position={[0,.22,0]}><coneGeometry args={[.165,.28,20,1,true]}/><meshStandardMaterial color="#f5b83d" metalness={.72} roughness={.24} side={THREE.DoubleSide}/></mesh>
    <mesh position={[0,.085,0]}><torusGeometry args={[.165,.02,10,24]}/><meshStandardMaterial color="#f8cc63" metalness={.72} roughness={.24}/></mesh>
    <mesh position={[0,.065,0]}><sphereGeometry args={[.045,12,10]}/><meshStandardMaterial color="#b45309" metalness={.6} roughness={.3}/></mesh>
    <mesh position={[0,.37,0]}><torusGeometry args={[.04,.012,8,16]}/><meshStandardMaterial color="#f8cc63" metalness={.72} roughness={.24}/></mesh>
    {[-1,1].map(s=><mesh key={s} position={[s*.075,.35,.04]} rotation={[0,0,s*.45]} scale={[1.3,.7,.5]}><sphereGeometry args={[.045,10,8]}/><meshStandardMaterial color="#c82333" roughness={.4}/></mesh>)}
  </>;
  if (kind==='wreath') return <>
    <mesh position={[0,.23,0]}><torusGeometry args={[.165,.055,12,24]}/><meshStandardMaterial color="#166534" roughness={.6}/></mesh>
    {[0,1,2,3,4,5].map(i=>{const a=i*Math.PI/3;return <mesh key={i} position={[Math.cos(a)*.165,.23+Math.sin(a)*.165,.052]}><sphereGeometry args={[.024,10,8]}/><meshStandardMaterial color="#dc2626" roughness={.3}/></mesh>;})}
    {[-1,1].map(s=><mesh key={s} position={[s*.055,.06,.055]} rotation={[0,0,s*.4]} scale={[1.2,.65,.5]}><sphereGeometry args={[.04,10,8]}/><meshStandardMaterial color="#eab308" metalness={.4} roughness={.35}/></mesh>)}
  </>;
  return <>
    <mesh position={[0,.06,0]}><cylinderGeometry args={[.045,.054,.12,8]}/><meshStandardMaterial color="#b57343"/></mesh>
    {[0,1,2].map(i=><mesh key={i} position={[0,.18+.095*i,0]} rotation={[0,i*.44,0]}>
      <coneGeometry args={[.18-.039*i,.225-.018*i,9]}/><meshStandardMaterial color={['#146954','#248268','#43a082'][i]} flatShading/>
    </mesh>)}
    <mesh geometry={parts.star} position={[0,.485,0]} scale={.27}><meshStandardMaterial color="#ffd066"/></mesh>
  </>;
}

/** 相纸按原图比例定尺寸。共用树上已经加载的图片，但不继承树上相框的裁切。 */
function GiftPhoto({url}:{url:string}) {
  const source=useTexture(url);
  const print=useMemo(()=>{
    const texture=source.clone();
    texture.repeat.set(1,1);
    texture.offset.set(0,0);
    texture.colorSpace=THREE.SRGBColorSpace;
    return texture;
  },[source]);
  useEffect(()=>()=>print.dispose(),[print]);
  const image=source.image as HTMLImageElement;
  const ratio=image.naturalWidth/image.naturalHeight;
  const w=Math.min(.55,.48*ratio), h=w/ratio;
  return <group name="gift-photo" rotation={[-.09,0,-.09]} position={[0,h/2-.13,0]}>
    <mesh><boxGeometry args={[w+.044,h+.078,.012]}/><meshBasicMaterial color="#fff5df" toneMapped={false}/></mesh>
    <mesh name="photo-print" position={[0,.018,.007]}>
      <planeGeometry args={[w,h]}/><meshBasicMaterial map={print} toneMapped={false}/>
    </mesh>
  </group>;
}

/** 圣诞卡从实际盒口向上露出，视口边缘让位；带关闭按钮，不长期遮挡拖动。 */
function GiftLetter({letter, paper, onClose}:{letter:Letter;paper:RefObject<HTMLElement|null>;onClose:()=>void}) {
  const zh=useStore(s=>s.language==='zh');
  const label=letter.kind==='love' ? (zh?'圣诞悄悄话':'A Christmas crush') :
    letter.kind==='bless' ? (zh?'圣诞祝福卡':'Holiday blessing') :
    letter.kind==='wish' ? (zh?'你在树上许的愿望':'Your wish from the tree') : (zh?'圣诞来信':'Christmas post');
  const accent=letter.kind==='love' ? '#ab4350' : letter.kind==='bless' ? '#b88224' : '#377667';
  const headColor=letter.kind==='love' ? '#92394b' : letter.kind==='bless' ? '#8f6215' : '#326459';
  const mark=letter.kind==='love' ? '♥' : letter.kind==='bless' ? '★' : '✦';
  const pos=useMemo(()=>new THREE.Vector3(),[]);
  // 礼盒只绑定愿望编号；移除原愿望后，所有引用它的盒子只留开盖状态。
  const wish=useStore(s=>letter.kind==='wish' ? s.wishCards.find(card=>card.id===letter.id) : undefined);
  if (letter.kind==='wish' && !wish) return null;
  return <Html position={[0,.76,.03]} zIndexRange={[6,6]} style={{pointerEvents:'none'}}
    calculatePosition={(node,camera,size)=>{
      node.getWorldPosition(pos);
      if (pos.distanceTo(camera.position)>GIFT_PICK_DISTANCE+12) return [-3000,-3000];
      pos.project(camera);
      if (Math.abs(pos.x)>1 || Math.abs(pos.y)>1 || Math.abs(pos.z)>1) return [-3000,-3000];
      const w=paper.current?.offsetWidth??204,h=paper.current?.offsetHeight??130;
      return [THREE.MathUtils.clamp((1+pos.x)*size.width/2-w/2,10,size.width-w-10),
        THREE.MathUtils.clamp((1-pos.y)*size.height/2-h,12,size.height-h-12)];
    }}>
    <article ref={paper} aria-label={label} className="relative rounded-sm px-4 pt-2.5 pb-2.5 shadow-lg"
      style={{width:'min(216px, 70vw)',pointerEvents:'auto',transform:'rotate(-2deg)',transformOrigin:'50% 100%',
        color:'#473b32',background:'linear-gradient(130deg,#fff8e4,#f4e7cc)',borderTop:'3px solid '+accent}}>
      <header className="flex items-center justify-between gap-2" style={{fontSize:11,letterSpacing:'.09em',color:headColor}}>
        <span className="flex items-center gap-1"><span>{label}</span><span aria-hidden="true">{mark}</span></span>
        <button type="button" aria-label={zh?'收起信纸':'Close letter'}
          onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();onClose();}}
          className="w-6 h-6 -mr-1.5 -mt-0.5 rounded-full flex items-center justify-center text-sm leading-none hover:bg-black/10 active:scale-90 transition-transform"
          style={{color:headColor}}>×</button>
      </header>
      <div className="wish-ink" tabIndex={0} aria-label={label}
        onWheel={e=>{if(e.currentTarget.scrollHeight>e.currentTarget.clientHeight) e.stopPropagation();}}
        onPointerDown={e=>{if(e.currentTarget.scrollHeight>e.currentTarget.clientHeight) e.stopPropagation();}}
        style={{visibility:'visible',opacity:1,maxHeight:'min(26dvh, 152px)',marginTop:6,whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:18,lineHeight:1.5}}>
        {letter.kind==='wish' ? wish?.text : zh?letter.zh:letter.en}
      </div>
    </article>
  </Html>;
}

interface BoxProps {
  index:number; color:string; parts:Parts; tap:RefObject<boolean>; steadyLetter:(index:number)=>void;
  photoUrl?:string; rememberOpened:(index:number,photo?:string)=>void;
  letterVisible:boolean; onFocusLetter:(index:number|null)=>void; onHoverChange:(hovered:boolean)=>void;
}
/** 每盒首次点击打开；信纸收起后再次点击已开盖礼盒可重看；悬停给与发光和放大反馈。 */
function GiftBoxGeometry({index,color,parts,tap,steadyLetter,photoUrl,rememberOpened,letterVisible,onFocusLetter,onHoverChange}:BoxProps) {
  const [openedKind,setOpenedKind]=useState<Kind|'photo'|null>(null);
  const [hovered,setHovered]=useState(false);
  const kind=openedKind ?? (photoUrl?'photo':GIFTS[index%GIFTS.length]);
  const open=openedKind!==null;
  const root=useRef<THREE.Group>(null), hinge=useRef<THREE.Group>(null), toy=useRef<THREE.Group>(null);
  const coil=useRef<THREE.Mesh>(null), head=useRef<THREE.Group>(null), sparks=useRef<THREE.Points>(null);
  const paper=useRef<HTMLElement>(null);
  const boundLetter=useRef<Letter|null>(null);
  const timing=useRef({start:0,yaw:0,settled:false,reduced:false});
  const hoverScale=useRef(1);
  const positions=useMemo(()=>new Float32Array(SPARKS*3),[]);
  function openGift(event:ThreeEvent<MouseEvent>) {
    if (!tap.current || event.nativeEvent.button!==0 || event.distance>GIFT_PICK_DISTANCE || event.delta>CLICK_SLOP) return;
    event.stopPropagation();
    if (!root.current) return;
    if (open) {
      if (boundLetter.current) onFocusLetter(letterVisible ? null : index);
      return;
    }
    // 只在第一次拆这盒时定下信件。愿望没有署名或远端来源，只取本页已经挂好的原文。
    if (kind==='love'||kind==='wish'||kind==='bless') {
      const variant=variantForKind(index,kind);
      const cards=useStore.getState().wishCards;
      const wish=kind==='wish' && cards.length && variant%4===0 ? cards[Math.floor(variant/4)%cards.length] : null;
      if (wish) {
        boundLetter.current={kind:'wish',id:wish.id};
      } else if (kind==='love') {
        const [zh,en]=LOVE_NOTES[variant%LOVE_NOTES.length];
        boundLetter.current={kind:'love',zh,en};
      } else if (kind==='bless') {
        const [zh,en]=BLESS_CARDS[variant%BLESS_CARDS.length];
        boundLetter.current={kind:'bless',zh,en};
      } else {
        const [zh,en]=TREE_MAIL[variant%TREE_MAIL.length];
        boundLetter.current={kind:'mail',zh,en};
      }
      steadyLetter(index);
      onFocusLetter(index);
    }
    const eye=root.current.worldToLocal(event.camera.getWorldPosition(new THREE.Vector3()));
    timing.current={start:performance.now(),yaw:Math.atan2(eye.x,eye.z),
      settled:false,reduced:window.matchMedia('(prefers-reduced-motion: reduce)').matches};
    rememberOpened(index,photoUrl);
    setOpenedKind(kind);
  }
  useFrame((_, delta)=>{
    if (root.current) {
      const targetScale = hovered && (!open || boundLetter.current) ? 1.12 : 1;
      if (Math.abs(hoverScale.current - targetScale) > 0.002) {
        hoverScale.current = THREE.MathUtils.lerp(hoverScale.current, targetScale, Math.min(1, delta * 14));
        root.current.scale.setScalar(hoverScale.current);
      }
    }
    if (!open||!hinge.current||timing.current.settled) return;
    const anim=timing.current, t=(performance.now()-anim.start)/1000;
    const ease=THREE.MathUtils.smoothstep;
    const lid=anim.reduced ? 1 : ease(t,0,.31);
    const rise=anim.reduced ? 1 : ease(t,.13,.57);
    hinge.current.rotation.x=-2.10*lid;
    if (toy.current) {
      toy.current.visible=rise>.01;
      toy.current.rotation.y=anim.yaw;
      if (kind==='jack'&&coil.current&&head.current) {
        // 先弹过头、再轻晃两下，弹簧与头始终相连；最后保持完全打开，不参与自动收盒。
        const age=Math.max(0,t-.3);
        const wobble=anim.reduced||t>1.9 ? 0 : Math.sin(age*14)*Math.exp(-age*2.9);
        const stretch=rise*(1+.35*wobble);
        coil.current.scale.y=stretch;
        head.current.position.y=.59*stretch;
        head.current.rotation.z=.16*wobble;
      } else toy.current.position.y=.025+.64*rise;
    }
    if (paper.current) {
      paper.current.style.opacity=String(rise);
      paper.current.style.transform=`translateY(${(1-rise)*13}px) rotate(-2deg) scale(${.88+.12*rise})`;
    }
    if (sparks.current) {
      const p=(t-.2)/.84;
      sparks.current.visible=!anim.reduced&&p>0&&p<1;
      if (sparks.current.visible) {
        for(let i=0;i<SPARKS;i++) {
          const a=i*2.39996,r=p*(.22+.025*i);
          positions[i*3]=Math.cos(a)*r;positions[i*3+1]=.48+p*(.52+(i%3)*.13);positions[i*3+2]=Math.sin(a)*r;
        }
        sparks.current.geometry.getAttribute('position').needsUpdate=true;
        (sparks.current.material as THREE.PointsMaterial).opacity=Math.min(p*8,1-p);
      }
    }
    if (t>=1.9) anim.settled=true;
  });
  const ribbonColor = index % 2 === 0 ? '#ffffff' : '#ffe29a';
  const glow = hovered && (!open || boundLetter.current) ? 0.24 : 0;
  const letter=boundLetter.current;
  return <group ref={root} name={`gift-${index+1}-${kind}`} onClick={openGift}
    onPointerOver={e=>{if(e.distance<=GIFT_PICK_DISTANCE){e.stopPropagation();setHovered(true);onHoverChange(true);}}}
    onPointerOut={()=>{setHovered(false);onHoverChange(false);}}>
    <mesh geometry={parts.shell} castShadow receiveShadow><meshStandardMaterial color={color} roughness={.3} metalness={.4} emissive="#ffe29a" emissiveIntensity={glow}/></mesh>
    <mesh geometry={parts.bands}><meshStandardMaterial color={ribbonColor} roughness={.36} metalness={index % 2 === 0 ? 0.05 : 0.35}/></mesh>
    <group name="lid" ref={hinge} position={[0,.5,-.3]}>
      <mesh geometry={parts.lid} castShadow receiveShadow><meshStandardMaterial color={color} roughness={.3} metalness={.4} emissive="#ffe29a" emissiveIntensity={glow}/></mesh>
      <mesh geometry={parts.lidBands}><meshStandardMaterial color={ribbonColor} roughness={.36} metalness={index % 2 === 0 ? 0.05 : 0.35}/></mesh>
    </group>
    {open&&<>
      {!letter&&<group ref={toy} name={kind} position={[0,.23,0]} visible={false}>
        {kind==='jack'?<>
          <mesh ref={coil} geometry={parts.spring}><meshStandardMaterial color="#d9b776" metalness={.65} roughness={.3}/></mesh>
          <group ref={head} name="jack-head"><JackHead parts={parts}/></group>
        </>:kind==='photo' ? (photoUrl&&<Suspense fallback={null}><GiftPhoto url={photoUrl}/></Suspense>) : <Keepsake kind={kind} parts={parts}/>}
      </group>}
      {letter&&letterVisible&&<GiftLetter letter={letter} paper={paper} onClose={()=>onFocusLetter(null)}/>}
      <points ref={sparks} visible={false} frustumCulled={false} raycast={()=>{}}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]}/></bufferGeometry>
        <pointsMaterial color="#ffdc86" size={.037} transparent blending={THREE.AdditiveBlending} depthWrite={false}/>
      </points>
    </>}
  </group>;
}

const Gifts = () => {
  const groupRef = useRef<THREE.Group>(null);
  const morphProgress = useStore((state) => state.morphProgress);
  const count = TREE_CONFIG.giftCount;
  const photos=useStore(s=>s.showExamplePhotos ? featuredPhotos : s.uploadedPhotoUrls);
  const openedSlots=useRef(new Map<number,string|undefined>());
  const rememberOpened=(i:number,photo?:string)=>{openedSlots.current.set(i,photo);};
  const photoSlots=useMemo(()=>{
    const assigned=new Map<number,string>(), used=new Set<string>();
    // 已拆的礼物不换内容；个人照片被移除时留空，不拿新照片补进这个开着的盒子。
    for (const [i,url] of openedSlots.current) {
      if (url && (photos.includes(url)||featuredPhotos.includes(url))) {assigned.set(i,url);used.add(url);}
    }
    const remaining=photos.filter(url=>!used.has(url));
    // 从六种原有礼物之后开始分配，每张只进一个未拆盒；盒子不足的照片仍归树上的相册。
    for (let n=0,j=0;n<count && j<remaining.length;n++) {
      const i=(GIFTS.length+n)%count;
      if (!openedSlots.current.has(i)) assigned.set(i,remaining[j++]);
    }
    return assigned;
  },[photos,count]);

  // Generate Positions using same logic as Ornaments (Surface of tree) + full base pile around tree foot
  const { chaosPositions, targetPositions, scales } = useMemo(() => {
    const attrs = generateTreeAttributes(count, 'ornament');
    const pileStart = Math.max(LANDMARKS.length, count - BASE_PILE_COUNT);
    for (let i = 0; i < count; i++) {
      if (i >= pileStart) {
        const k = i - pileStart;
        const inner = k < 10;
        const ringCount = inner ? 10 : BASE_PILE_COUNT - 10;
        const slot = inner ? k : k - 10;
        const angle = (slot / ringCount) * Math.PI * 2 + (inner ? 0.18 : 0.48) + ((k * 37) % 11) * 0.025;
        const radius = inner ? 4.35 + (k % 3) * 0.42 : 5.65 + (k % 4) * 0.36;
        const y = -8.75 + (inner && k % 3 === 0 ? 0.48 : 0) + (k % 2) * 0.12;
        attrs.targetPositions[i * 3] = Math.cos(angle) * radius;
        attrs.targetPositions[i * 3 + 1] = y;
        attrs.targetPositions[i * 3 + 2] = Math.sin(angle) * radius;
        attrs.scales[i] = inner ? 0.88 + (k % 3) * 0.14 : 0.78 + (k % 4) * 0.12;
      } else {
        // 树身礼盒保留明显可见的最小尺寸，不缩到看不清
        attrs.scales[i] = Math.max(0.42, attrs.scales[i] * 0.72 + 0.32);
      }
    }
    return attrs;
  }, [count]);

  const parts=useMemo(makeGiftParts,[]);
  useEffect(()=>()=>{Object.values(parts).forEach(g=>g.dispose());},[parts]);
  const colors=useMemo(()=>{
    const palette=[
      COLORS.giftRed, COLORS.giftGreen, COLORS.giftBlue, COLORS.giftGold, COLORS.ornamentRed,
      '#9f1239', '#0f766e', '#7e22ce', '#b45309', '#be185d',
    ];
    return Array.from({length:count},(_,i)=>LANDMARKS[i]?.color??palette[i % palette.length]);
  },[count]);
  const clock=useThree(s=>s.clock);
  const letterPhases=useRef(new Map<number,number>());
  const steadyLetter=(index:number)=>{letterPhases.current.set(index,clock.elapsedTime);};
  const tap=useRef(false);
  const [activeLetter, setActiveLetter] = useState<number | null>(null);
  const hoverCount = useRef(0);
  const surface=useThree(s=>s.events.connected||s.gl.domElement) as HTMLElement;
  const canvas=useThree(s=>s.gl.domElement);
  const onHoverChange = (hovered: boolean) => {
    hoverCount.current = Math.max(0, hoverCount.current + (hovered ? 1 : -1));
    if (hoverCount.current > 0) canvas.dataset.hoverGift = 'true';
    else delete canvas.dataset.hoverGift;
  };
  useEffect(()=>()=>{ delete canvas.dataset.hoverGift; },[canvas]);
  useEffect(()=>{
    // 记录整段手势，拖出再拖回或双指缩放都不能拆礼物；Esc 收起当前信纸。
    let pointer=-1,x=0,y=0;
    const down=(e:PointerEvent)=>{tap.current=e.isPrimary&&e.button===0&&e.target===canvas;pointer=e.pointerId;x=e.clientX;y=e.clientY;};
    const move=(e:PointerEvent)=>{if(e.pointerId===pointer&&Math.hypot(e.clientX-x,e.clientY-y)>CLICK_SLOP) tap.current=false;};
    const cancel=()=>{tap.current=false;};
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape') setActiveLetter(null);};
    surface.addEventListener('pointerdown',down,true);
    document.addEventListener('pointermove',move,true);
    document.addEventListener('pointercancel',cancel,true);
    window.addEventListener('blur',cancel);
    window.addEventListener('keydown',onKey);
    return ()=>{
      surface.removeEventListener('pointerdown',down,true);
      document.removeEventListener('pointermove',move,true);
      document.removeEventListener('pointercancel',cancel,true);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('keydown',onKey);
    };
  },[surface,canvas]);

  // Refs for individual gift groups to animate them
  const itemRefs = useRef<THREE.Group[]>([]);

  // Easing function
  const ease = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  useFrame(({ clock }) => {
    if (groupRef.current) {
        const t = ease(morphProgress);

        itemRefs.current.forEach((ref, i) => {
            if (!ref) return;

            const ix = i * 3;
            // Interpolate position
            const cx = chaosPositions[ix];
            const cy = chaosPositions[ix+1];
            const cz = chaosPositions[ix+2];

            const tx = targetPositions[ix];
            const ty = targetPositions[ix+1];
            const tz = targetPositions[ix+2];

            // 保留两个固定取景点和其余盒子的原有分布，只统一开盖行为。
            const special = LANDMARKS[i];
            const x = THREE.MathUtils.lerp(special?.scattered[0] ?? cx, special?.resting[0] ?? tx, t);
            const y = THREE.MathUtils.lerp(special?.scattered[1] ?? cy, special?.resting[1] ?? ty, t);
            const z = THREE.MathUtils.lerp(special?.scattered[2] ?? cz, special?.resting[2] ?? tz, t);

            ref.position.set(x, y, z);

            // Floating effect when scattered
            if (morphProgress < 0.5) {
                // 每张打开的卡都停在自己的摇摆位置，打开下一盒不影响之前的卡。
                const time = letterPhases.current.get(i) ?? clock.elapsedTime;
                ref.position.y += Math.sin(time * 2 + i) * 0.05;
                ref.rotation.x = Math.sin(time + i) * 0.2;
                ref.rotation.z = Math.cos(time + i) * 0.2;
            } else {
                // Stabilize rotation to face outwards or just zero
                // For simplicity, reset rotation, maybe slight random tilt
                ref.rotation.set(0, i, 0);
            }

            // Scale
            const s = (special ? 0.55 : scales[i]) * (0.8 + 0.2 * t); // slightly larger
            ref.scale.setScalar(s);
        });
    }
  });

  return (
    <group ref={groupRef}>
        {colors.map((color, i) => (
            <group key={i} ref={(el) => { if (el) itemRefs.current[i] = el; }}>
                <GiftBoxGeometry index={i} color={color} parts={parts} tap={tap} steadyLetter={steadyLetter}
                  photoUrl={photoSlots.get(i)} rememberOpened={rememberOpened}
                  letterVisible={activeLetter === i} onFocusLetter={setActiveLetter} onHoverChange={onHoverChange} />
            </group>
        ))}
    </group>
  );
};

export default Gifts;
