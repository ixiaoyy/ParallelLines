import type { AfeiActivity } from './useAfeiPet'

// 阿废的问号呆毛、半睁眼、奶油色团子和四叶贴。按 DeskSprite 的调色板逐格绘制，
// 末两行预留给走路时的起伏和桌沿遮挡，避免缩小出租屋图集后细节糊在一起。
const palette = {
  '#': '#3b2239', c: '#ffdbab', w: '#fff3cf', a: '#f5b58e', s: '#c98680',
  b: '#ff907b', g: '#569747', G: '#315e43', y: '#ffe884', t: '#9e717b',
  v: '#857299', V: '#544264', r: '#c23e43', u: '#9be0ff', z: '#593f67'
}
const tuft = [
  '........####........',
  '.......#....#.......',
  '.......#...##.......',
  '..........##........',
  '....##.#######.##...',
  '...####wwwcccc####..',
  '...##wwccccccccc##..',
  '...#wcccccccccccc#..',
]
const eyes = [
  '...#c####ccc####c#..',
  '..#ccw#wccccw#wccc#.',
  '..#cctttcc#ctttccc#.',
  '.#cbbccccccccbbccc#.',
]
const belly = [
  '.#cccccccccccccgcca#',
  '.#ccccccccccccgygca#',
  '.#accccccccccccgcas#',
  '..#sa###cccc###aass#',
]
const feet = ['...##cwc#ss#cwc####.', '.....###.##.###.....']
const stand = [...tuft, ...eyes, ...belly, ...feet]
const typing = [
  ...tuft, ...eyes,
  '.#cccccccccccccgcca#',
  '.#ccccccccccccgygca#',
  '.#acc###cccccccgcas#',
  '..#s#wwc#ccc###aass#',
  '...##ccc#ss#cwc####.',
  '.....###.##.###.....',
]
const held = [
  ...tuft,
  '...#c###cccc###cc#..',
  '..#c#ww#ccc#ww#ccc#.',
  '..#c#w##ccc#w##ccc#.',
  '##cbbcccc#cccbbccc##',
  '#w#ccccc#r#ccccgc#w#',
  '#cc#ccccccccccgygcc#',
  '.##acccccccccccgc##.',
  '..#sa###cccc###aas#.',
  '...##cwc#ss#cwc###..',
  '....#ccc####ccc#....',
]
const sleeping = [
  '....................',
  '....................',
  '................zzzz',
  '..................z.',
  '.............zzz.z..',
  '......###.....z.zzzz',
  '.....#...#...zzz....',
  '........#...........',
  '......#########.....',
  '....##wwccccccc##...',
  '...#wcccccccccccc#..',
  '..#ccccccccccccccc#.',
  '.#cc#cc#ccc#cc#ccca#',
  '.#cbb##ccccc##cgcaa#',
  '#VVVcccc##ccccgygca#',
  '#vvvVV###ccccccgass#',
  '.#vvvv#ww#aaaassss#.',
  '..####V###V#######..',
]
// 休养时也趴着，但没有睡眠标志。
const resting = sleeping.map(row => row.replaceAll('z', '.'))
const reading = [
  ...tuft, ...eyes,
  '#####ccc#####ccgcca#',
  '#Gggg###gggG#cgygca#',
  '#Gyyyg#gyyyG#ccgcas#',
  '##cggg#gggc##ccaass#',
  '#wc#gg#gg#wc#ss####.',
  '.##############.....',
]
const noodles = [
  ...tuft,
  '...#ccccccccccccc#..',
  '..#cc#cc#ccc#cc#cc#.',
  '..#ccc##ccccc##ccc#.',
  '.#cbbcccc##cccbbcc#.',
  '.#cccccccyyccccgcca#',
  '.#ccc####yy###gygca#',
  '.#ac#wwwyyyyww#gcas#',
  '..##cc#rrrrr#cc#ass#',
  '...#wc#rywyr#cw####.',
  '....###########.....',
]
const phone = [
  ...tuft, ...eyes,
  '.#cc######cccccgcca#',
  '.#cc#vVvv#ccccgygca#',
  '.#ac#vvvv#cccccGcas#',
  '..##wc#vv#c###caass#',
  '...#cc#vv##cwc#####.',
  '....#######.###.....',
]
const moving = [
  ...tuft,
  '...#c#cccccccc#cc#..',
  '..#ccc###cc###ccuc#.',
  '..#ccccccccccccccuc#',
  '.#cbbcccc###ccbbcc#.',
  ...belly, ...feet
]

/** 取当前公开动作的坐姿；抓起、走路属于本地临时动作，不改变房间状态。 */
export function afeiSkin(activity?: AfeiActivity) {
  const seated = {
    sleep: sleeping, rest: resting, study: reading, eat: noodles, stall: noodles,
    play: phone, exercise: moving, idle: stand, work: typing, shift: typing,
    interview: typing, startup: typing
  }
  return {
    name: 'afei', palette, size: { w: 20, h: 20 }, anchor: { x: 10, y: 20 },
    frames: {
      idle: activity ? seated[activity] : stand, held,
      walk: [
        [...tuft, ...eyes, ...belly, '...##cwc#ss#####....', '.....###.##.........'],
        [...tuft, ...eyes, ...belly, '...######ss#cwc####.', '.........##.###.....']
      ]
    }
  }
}
