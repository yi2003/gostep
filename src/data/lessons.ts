import { BLACK, WHITE, getGroup } from '../engine/goEngine'
import { l, type L10n } from '../i18n'
import type { Chapter, Goal, Lesson, MoveContext, PointRef } from './lessonTypes'

const move = (when: (ctx: MoveContext) => boolean): Goal => ({ type: 'move', when })
const at = (...points: PointRef[]) => move((c) => points.some((p) => c.pt(p) === c.idx))
const captures = (n: number) => move((c) => c.captured.length >= n)
/** A lone new stone with exactly `n` liberties. */
const loneStoneWith = (n: number) =>
  move((c) => {
    const g = getGroup(c.after.board, c.idx)!
    return g.stones.length === 1 && g.liberties.length === n
  })

export const chapters: Chapter[] = [
  { id: 1, seal: '气', title: l('Liberties & Capture', '气与提子'), blurb: l('Stones live by breathing.', '棋子靠气而活。') },
  { id: 2, seal: '连', title: l('Connect, Cut & Atari', '连接、切断与打吃'), blurb: l('Together strong, apart weak.', '合则强，分则弱。') },
  { id: 3, seal: '劫', title: l('Forbidden Moves', '禁入点与打劫'), blurb: l('The only two places you cannot play.', '仅有的两种不能下。') },
  { id: 4, seal: '活', title: l('Life & Two Eyes', '做活与两只真眼'), blurb: l('How a group lives forever.', '一块棋如何长生。') },
  { id: 5, seal: '空', title: l('Territory & Counting', '围空与终局数子'), blurb: l('Whoever holds more of the board wins.', '占地多者为胜。') },
  { id: 6, seal: '弈', title: l('First Real Game', '第一盘棋'), blurb: l('Nine lines, one gentle opponent.', '九路棋盘，温和对手。') },
]

export const lessons: Lesson[] = [
  // ─── Chapter 1 ───────────────────────────────────────────────────────────
  {
    id: '1.1',
    chapter: 1,
    size: 5,
    title: l('Breathe', '气'),
    steps: [
      {
        setup: ['.....', '.....', '..a..', '.....', '.....'],
        prompt: l('Place your black stone in the very center.', '把黑子下在棋盘正中央。'),
        hint: l('Find the point where the middle lines cross.', '找到中间两条线的交叉点。'),
        goal: at('a'),
        solution: ['a'],
        wrong: l('That works too, but let us start in the center.', '也能下，不过先从正中央开始。'),
        done: l('The green dots are its liberties: four open points to breathe.', '绿点就是它的“气”：四口气。'),
      },
      {
        prompt: l('Now place one on an edge, away from the corners.', '再下一子在边上，避开角。'),
        hint: l('Any outer line works, except its two ends.', '最外圈的线上都行，除了两端的角。'),
        goal: loneStoneWith(3),
        solution: ['C1'],
        wrong: l('Look for the outer line, but not a corner.', '找最外圈的线，但不是角。'),
        done: l('The edge takes one liberty away, leaving three.', '边上少一口气，只剩三口。'),
      },
      {
        prompt: l('Last, try an open corner.', '最后，下在一个空着的角上。'),
        hint: l('Pick a corner with no stone beside it.', '选一个旁边没有棋子的角。'),
        goal: loneStoneWith(2),
        solution: ['A5'],
        wrong: l('Choose a corner point with nothing next to it.', '选一个旁边没有棋子的角。'),
        done: l('Only two liberties, so corner stones are easiest to catch.', '角上只有两口气，最容易被吃。'),
      },
    ],
  },
  {
    id: '1.2',
    chapter: 1,
    size: 5,
    title: l('Surround & Capture', '吃子'),
    steps: [
      {
        setup: ['.....', '..X..', '.XOX.', '..a..', '.....'],
        prompt: l('White has one liberty left. Fill it.', '白子只剩一口气，把它堵上。'),
        hint: l('Three sides are blocked, so look at the open one.', '三面已堵，看看哪面还开着。'),
        goal: captures(1),
        solution: ['a'],
        punish: 'a',
        wrong: l('White stretched out and gained fresh liberties.', '白棋一长，又有气了。'),
        done: l('No liberties left, so the stone leaves the board.', '没有气的棋子，就要离开棋盘。'),
      },
      {
        setup: ['OX...', 'a....', '.....', '.....', '.....'],
        prompt: l('Capture the white stone in the corner.', '吃掉角上的白子。'),
        hint: l('The corner itself already blocks two sides.', '角本身已经替你挡住了两面。'),
        goal: captures(1),
        solution: ['a'],
        punish: 'a',
        wrong: l('White slipped down the side.', '白棋沿着边溜走了。'),
        done: l('In a corner, two stones are enough to capture.', '在角上，两颗子就能吃住对方。'),
      },
    ],
  },
  {
    id: '1.3',
    chapter: 1,
    size: 5,
    title: l('Capture a Group', '吃一整块'),
    steps: [
      {
        setup: ['....e', '.XX..', 'XOOa.', 'XbX..', '.X...'],
        prompt: l('Touching stones share liberties. Block the way out first.', '相连的棋子共用气，先堵住出口。'),
        hint: l('One liberty opens to the board, the other is a dead end.', '一口气通向外面，另一口是死路。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        reply: 'e',
        wrong: l('White ran into the open side.', '白棋从开口跑出去了。'),
        done: l('White is stuck and plays elsewhere.', '白棋跑不掉，只好下别处。'),
      },
      {
        prompt: l('Fill the last shared liberty.', '填上它们最后一口公共的气。'),
        hint: l('It is directly under the left white stone.', '就在左边白子的正下方。'),
        goal: captures(2),
        solution: ['b'],
        wrong: l('Close, but the pair still has one liberty.', '差一点，这两子还有一口气。'),
        done: l('The two stones lived together and left together.', '两子同生，也同去。'),
      },
    ],
  },
  {
    id: '1.4',
    chapter: 1,
    size: 5,
    title: l('Save Your Stone', '长气逃生'),
    steps: [
      {
        setup: ['.....', '..O..', '.OXO.', '..a..', '.....'],
        prompt: l('Your stone has one liberty. Extend to save it.', '你的黑子只剩一口气，长出去救它。'),
        hint: l('Grow in the only open direction.', '往唯一开着的方向走。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        wrong: l('White filled the last liberty and took your stone.', '白棋堵上最后一口气，提走了黑子。'),
        done: l('One liberty became three. Being down to one is called atari.', '一口气变三口。只剩一口气叫“被打吃”。'),
      },
      {
        setup: ['.....', '..OX.', '.OXOX', '..ba.', '.....'],
        prompt: l('Atari again. This time, capture the attacker instead.', '又被打吃了，这次反过来吃掉对方。'),
        hint: l('One of the white stones is in atari too.', '有一颗白子也只剩一口气。'),
        goal: captures(1),
        solution: ['a'],
        punish: 'b',
        wrong: l('Look for the white stone with one liberty.', '找找只剩一口气的白子。'),
        done: l('Capturing an attacker also frees your stone.', '吃掉围你的子，自己也就活了。'),
      },
    ],
  },

  // ─── Chapter 2 ───────────────────────────────────────────────────────────
  {
    id: '2.1',
    chapter: 2,
    size: 5,
    title: l('Connect the Group', '连起来'),
    steps: [
      {
        setup: ['..O..', '.OXO.', '..aXO', '...O.', '.....'],
        prompt: l('Diagonal stones are not connected. Join them with one move.', '斜着的棋子没有相连，用一手把它们连上。'),
        hint: l('One point touches both black stones.', '有一个点同时挨着两颗黑子。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        wrong: l('White took that point and captured both stones.', '白棋抢到要点，两颗黑子一起被提。'),
        done: l('Now they are one group and share every liberty.', '现在它们是一块棋，气也共用。'),
      },
    ],
  },
  {
    id: '2.2',
    chapter: 2,
    size: 5,
    title: l('Cut Them Apart', '切断'),
    steps: [
      {
        setup: ['cX...', 'bOa..', 'XXOO.', '..X.X', '.....'],
        prompt: l('Stop the lone white stone from joining its friends.', '别让落单的白子和同伴连上。'),
        hint: l('Play where White wants to connect.', '白棋想连的地方，就是你的好点。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        reply: 'b',
        wrong: l('White connected, and now both parts are safe.', '白棋连上了，两边都安全了。'),
        done: l('Cut off, White tries to run along the edge.', '被切断的白棋想沿边逃跑。'),
      },
      {
        prompt: l('Capture the part you cut off.', '吃掉被你切下来的那一块。'),
        hint: l('It has one liberty, in the corner.', '它只剩角上一口气。'),
        goal: captures(2),
        solution: ['c'],
        wrong: l('The cut-off stones still have one liberty.', '被切下的白子还有一口气。'),
        done: l('Cut first, then capture the weaker side.', '先切断，再吃弱的一边。'),
      },
    ],
  },
  {
    id: '2.3',
    chapter: 2,
    size: 7,
    title: l('Double Atari', '双打吃'),
    steps: [
      {
        setup: ['.......', '.......', '..X.X..', '.XOaOX.', '..b.c..', '.......', '.......'],
        prompt: l('Find one move that threatens both white stones.', '找到一手棋，同时威胁两颗白子。'),
        hint: l('Look for a point that touches them both.', '找找同时挨着它们的那个点。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        reply: 'b',
        wrong: l('White linked up through the middle.', '白棋从中间连上了。'),
        done: l('Both are in atari, and White can save only one.', '两边都被打吃，白棋只能救一边。'),
      },
      {
        prompt: l('White saved the left stone. Take the other.', '白棋救了左边，吃掉另一颗。'),
        hint: l('The right stone has one liberty, just below it.', '右边白子只剩正下方一口气。'),
        goal: captures(1),
        solution: ['c'],
        punish: 'c',
        wrong: l('White used the time to save that one too.', '白棋趁机把这颗也救走了。'),
        done: l('Two threats at once always win something.', '一手两用，总有收获。'),
      },
    ],
  },
  {
    id: '2.4',
    chapter: 2,
    size: 5,
    title: l('Capture Race', '对杀'),
    steps: [
      {
        setup: ['pXsOa', 'OXXOX', '.OOX.', '.....', '.....'],
        prompt: l('Both groups have two liberties. Fill White’s outside one first.', '双方都是两口气，先紧白棋外面的气。'),
        hint: l('Leave the liberty between the two groups for last.', '两块棋中间那口公气，留到最后。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'p',
        reply: 'p',
        wrong: l('Now you are the one short of liberties.', '这下轮到你气不够了。'),
        done: l('Each side has one liberty, and it is your turn.', '双方各剩一口气，而现在轮到你。'),
      },
      {
        prompt: l('Win the race.', '赢下这场对杀。'),
        hint: l('Only the shared liberty is left.', '只剩中间那口公气了。'),
        goal: captures(2),
        solution: ['s'],
        punish: 's',
        wrong: l('One move too slow, and White captured first.', '慢了一步，被白棋先提了。'),
        done: l('Outside liberties first, shared ones last.', '先紧外气，后紧公气。'),
      },
    ],
  },

  // ─── Chapter 3 ───────────────────────────────────────────────────────────
  {
    id: '3.1',
    chapter: 3,
    size: 5,
    title: l('Suicide Is Illegal', '禁入点'),
    steps: [
      {
        setup: ['.....', '..O..', '.OaO.', '..O..', '.....'],
        prompt: l('Try to play inside the white ring.', '试着把棋下进白棋的包围圈里。'),
        hint: l('Tap the empty point in the middle of White.', '点一下白棋正中间的空点。'),
        goal: { type: 'illegal', reason: 'SUICIDE', points: ['a'] },
        solution: ['a'],
        wrong: l('That is allowed. Try the point inside the ring.', '这里可以下。试试圈里的那个点。'),
        done: l('A stone with no liberties cannot be placed.', '没有气的地方，不能落子。'),
      },
    ],
  },
  {
    id: '3.2',
    chapter: 3,
    size: 5,
    title: l('Capture Beats Suicide', '提子优先'),
    steps: [
      {
        setup: ['.XOX.', '.XOX.', '.OaO.', '..O..', '.....'],
        prompt: l('This point looks forbidden too. Play it anyway.', '这里看起来也不能下，偏要试一试。'),
        hint: l('Check how many liberties the top two white stones have.', '数数上面两颗白子还有几口气。'),
        goal: captures(2),
        solution: ['a'],
        wrong: l('Try the point ringed by white stones.', '试试被白子围住的那个点。'),
        done: l('Captured stones leave first, so yours can breathe.', '先提走对方的子，自己就有气了。'),
      },
    ],
  },
  {
    id: '3.3',
    chapter: 3,
    size: 5,
    title: l('The Ko Rule', '打劫'),
    steps: [
      {
        setup: ['.OX..', 'OXqX.', '.OX..', '...e.', 'tO...'],
        opening: [{ color: WHITE, at: 'q' }],
        prompt: l('White just took your stone. Try to take right back.', '白棋刚提了你一子，试着马上提回来。'),
        hint: l('Tap the point your stone just left.', '点一下你的棋子刚离开的地方。'),
        goal: { type: 'illegal', reason: 'KO', points: ['B2'] },
        solution: ['B2'],
        wrong: l('First, try the point marked 劫.', '先试试标着“劫”的那个点。'),
        done: l('Taking back at once could repeat forever, so ko forbids it.', '马上回提会没完没了，所以规则不允许。'),
      },
      {
        prompt: l('Play elsewhere first: threaten the lone white stone below.', '先下别处：威胁下方落单的白子。'),
        hint: l('Put it in atari from the corner.', '从角上打吃它。'),
        goal: at('t'),
        solution: ['t'],
        punish: 'B2',
        reply: 'B4',
        wrong: l('White ignored that and filled the ko.', '白棋不理会，把劫粘上了。'),
        done: l('White had to answer your threat, so the ko is open again.', '白棋只好应你的威胁，劫又可以提了。'),
      },
      {
        prompt: l('Now take the ko back.', '现在，把劫提回来。'),
        hint: l('The mark is gone, so that point is legal now.', '标记没了，那个点可以下了。'),
        goal: captures(1),
        solution: ['B2'],
        punish: 'B2',
        reply: 'D4',
        wrong: l('White filled the ko while you were away.', '你一走开，白棋就把劫粘上了。'),
        done: l('White may not retake, and has no threat to make.', '白棋不能马上回提，也没有劫材。'),
      },
      {
        prompt: l('Finish the ko by filling it.', '把劫粘上，结束它。'),
        hint: l('Connect at the point where you just captured.', '接在你刚提子的那个点。'),
        goal: at('q'),
        solution: ['q'],
        punish: 'q',
        wrong: l('White retook the ko.', '白棋又把劫提了回去。'),
        done: l('Connected and solid. The ko is yours.', '连成一片，这个劫归你了。'),
      },
    ],
  },

  // ─── Chapter 4 ───────────────────────────────────────────────────────────
  {
    id: '4.1',
    chapter: 4,
    size: 7,
    title: l('One Eye Isn’t Enough', '一只眼会死'),
    steps: [
      {
        setup: ['eOa....', 'OOX....', 'XX.....', '.......', '.......', '.....f.', '.......'],
        prompt: l('White has one inside space, an eye. Close the outside first.', '白棋里面有一只“眼”，先堵住外面的气。'),
        hint: l('One white liberty is still open along the top edge.', '白棋在上边还有一口外气。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        reply: 'f',
        wrong: l('White pushed out and is no longer surrounded.', '白棋冲了出来，不再被围住。'),
        done: l('White’s only liberty now is the eye itself.', '白棋现在只剩眼里这一口气。'),
      },
      {
        prompt: l('Now play inside the eye.', '现在，下进它的眼里。'),
        hint: l('Capture beats suicide, remember?', '还记得吗？提子优先。'),
        goal: captures(3),
        solution: ['e'],
        wrong: l('The eye in the corner is what keeps White alive.', '白棋靠角上那只眼撑着。'),
        done: l('One eye can always be filled last.', '只有一只眼，最后总会被填上。'),
      },
    ],
  },
  {
    id: '4.2',
    chapter: 4,
    size: 7,
    title: l('Make Two Eyes', '做两只真眼'),
    steps: [
      {
        setup: ['XbacXO.', 'XXXXXO.', 'OOOOOO.', '.......', '.......', '.......', '.......'],
        prompt: l('Split your inner space into two separate eyes.', '把里面的空间分成两只独立的眼。'),
        hint: l('Three points in a row have one middle.', '一排三个点，只有一个中间。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        wrong: l('White took the middle, so only one eye remains.', '白棋占了中间，你只剩一只眼。'),
        done: l('Two eyes, side by side.', '两只眼，做好了。'),
      },
      {
        color: WHITE,
        prompt: l('Switch sides: as White, try to fill an eye.', '换你执白：试着填掉一只眼。'),
        hint: l('Tap either empty point inside Black.', '点黑棋里面任意一个空点。'),
        goal: { type: 'illegal', reason: 'SUICIDE', points: ['b', 'c'] },
        solution: ['b'],
        wrong: l('Try one of the two eyes inside Black.', '试试黑棋里面的两只眼。'),
        done: l('White can never fill both, so Black lives forever.', '白棋无法同时填两只眼，黑棋永远活着。'),
      },
    ],
  },
  {
    id: '4.3',
    chapter: 4,
    size: 7,
    title: l('Spot the False Eye', '假眼'),
    steps: [
      {
        setup: ['tOOfOa.', 'OOOOX..', 'XXXX...', '.......', '.......', '.......', '.......'],
        prompt: l('White seems to have two eyes. Tap the weak one.', '白棋看似有两只眼，点出不牢靠的那只。'),
        hint: l('One eye relies on a stone that is cut off.', '有只眼靠一颗没连上的白子撑着。'),
        goal: { type: 'identify', points: ['f'] },
        solution: ['f'],
        wrong: l('Not that one. A solid eye has all its stones connected.', '不是这里。真眼四周的子都连在一起。'),
        done: l('A false eye: its right-hand stone is not connected.', '这是假眼：右边那颗子没有连上。'),
      },
      {
        prompt: l('Threaten the stone that holds the false eye together.', '威胁撑着假眼的那颗白子。'),
        hint: l('Put the stone on its right side in atari.', '从右边打吃那颗白子。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        reply: 'f',
        wrong: l('White strengthened the weak stone.', '白棋把弱子补强了。'),
        done: l('White had to fill the false eye to save it.', '白棋为了救它，只好自己填掉假眼。'),
      },
      {
        prompt: l('Only one eye is left. Capture everything.', '只剩一只眼了，全部提掉。'),
        hint: l('Play inside the last real eye.', '下进最后那只真眼里。'),
        goal: captures(8),
        solution: ['t'],
        wrong: l('White still breathes through the corner eye.', '白棋还靠角上的眼喘气。'),
        done: l('One real eye plus one false eye is still death.', '一真一假，还是死棋。'),
      },
    ],
  },
  {
    id: '4.4',
    chapter: 4,
    size: 7,
    title: l('Kill the Group', '破眼杀棋'),
    steps: [
      {
        setup: ['abOX...', 'cOOX...', 'OOX....', 'XX.....', '.......', '.......', '.......'],
        prompt: l('Play the one point that stops White making two eyes.', '下在要点上，不让白棋做出两只眼。'),
        hint: l('Where would White play to live?', '换成白棋，会下在哪里做活？'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        reply: 'b',
        wrong: l('White took the key point and now has two eyes.', '白棋抢到要点，做成了两只眼。'),
        done: l('White struggles, but the space will not split.', '白棋挣扎，却分不出两只眼。'),
      },
      {
        prompt: l('White has one liberty. Finish it.', '白棋只剩一口气，结束它。'),
        hint: l('One empty point is left inside.', '里面只剩一个空点了。'),
        goal: captures(6),
        solution: ['c'],
        punish: 'c',
        wrong: l('White captured your stone and got away.', '白棋提掉你的子，逃过一劫。'),
        done: l('Your opponent’s best point is often yours too.', '敌之要点，即我之要点。'),
      },
    ],
  },

  // ─── Chapter 5 ───────────────────────────────────────────────────────────
  {
    id: '5.1',
    chapter: 5,
    size: 7,
    title: l('Corners Are Cheap', '金角银边\u200b草肚皮'),
    steps: [
      {
        setup: ['..X....', '..X....', 'ab.....', '.......', '.......', '.......', '.......'],
        prompt: l('Wall off the four corner points.', '围住角上的四个点。'),
        hint: l('Two more stones along the third row close it.', '第三行再下两子就围好了。'),
        goal: { type: 'fill', points: ['a', 'b'] },
        solution: ['a', 'b'],
        wrong: l('Close the wall under the corner instead.', '把角下面的墙补上。'),
        done: l('Four stones, four points of territory.', '四颗子，围住四目空。'),
        territory: ['A1', 'B1', 'A2', 'B2'],
      },
      {
        setup: ['.......', '..XX...', '.X..X..', '.X..a..', '..bc...', '.......', '.......'],
        prompt: l('Now wall off four points in the center.', '再到中央围四个点。'),
        hint: l('Three gaps remain on the lower right.', '右下方还有三个缺口。'),
        goal: { type: 'fill', points: ['a', 'b', 'c'] },
        solution: ['a', 'b', 'c'],
        wrong: l('Close the gaps in the ring instead.', '把圈上的缺口补上。'),
        done: l('Eight stones for the same four points: start in corners.', '同样四目要八颗子，所以先占角。'),
        territory: ['C3', 'D3', 'C4', 'D4'],
      },
    ],
  },
  {
    id: '5.2',
    chapter: 5,
    size: 7,
    title: l('Close the Border', '收官封口'),
    steps: [
      {
        setup: ['...XO..', '...XO..', '..XO...', '..XO...', '...XO..', '...XO..', '...ab..'],
        prompt: l('One gap is left in the border. Seal your side.', '边界还剩一个缺口，把你这边封好。'),
        hint: l('Follow the wall down to the bottom edge.', '顺着墙一直看到最下边。'),
        goal: at('a'),
        solution: ['a'],
        punish: 'a',
        reply: 'b',
        wrong: l('White slipped through into your area.', '白棋从缺口钻进来了。'),
        done: l('Everything behind your wall now belongs to you.', '墙后面的空，现在都是你的。'),
        territory: true,
      },
    ],
  },
  {
    id: '5.3',
    chapter: 5,
    size: 7,
    title: l('When to Pass & Score', '停着与终局'),
    steps: [
      {
        setup: ['..XO...', '..XO...', '...XO..', '...XO..', '...XO..', '...XO..', '...XO..'],
        prompt: l('No gaps remain, so nothing is left to gain. Press Pass.', '边界都封好了，再下也没有收获，按“停一手”。'),
        hint: l('The Pass button is under the instruction.', '“停一手”按钮就在说明下方。'),
        goal: { type: 'pass' },
        solution: ['pass'],
        wrong: l('Playing there gains nothing, because it is already settled.', '下在这里没有收获，胜负已定。'),
        done: l('Stones plus territory: Black leads by half a point.', '子与空相加，黑棋以半目胜出。'),
        territory: true,
        scoreKomi: 2.5,
      },
    ],
  },
]

export type Level = 'seedling' | 'apprentice' | 'club'

export interface GameLesson {
  id: string
  level: Level
  title: L10n
  rank: string
  blurb: L10n
}

/** Chapter 6: finishing a game against each opponent earns its mark. */
export const gameLessons: GameLesson[] = [
  { id: '6.1', level: 'seedling', rank: '~25k', title: l('Seedling', '初学'), blurb: l('Leaves you plenty of openings.', '处处留有余地。') },
  { id: '6.2', level: 'apprentice', rank: '~18k', title: l('Apprentice', '小成'), blurb: l('Captures, defends and takes corners.', '会吃子，会防守，会占角。') },
  { id: '6.3', level: 'club', rank: '~12k', title: l('Club', '雅弈'), blurb: l('Reads ahead before every move.', '每一手都会推演。') },
]

export const lessonIdsOfChapter = (chapter: number): string[] =>
  chapter === 6 ? gameLessons.map((g) => g.id) : lessons.filter((x) => x.chapter === chapter).map((x) => x.id)

export const playerColor = (step: { color?: 1 | -1 }) => step.color ?? BLACK
