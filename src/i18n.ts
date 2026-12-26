import type { HintReason } from './engine/ai'

export type Lang = 'en' | 'zh'
/** A string in both languages. */
export interface L10n {
  en: string
  zh: string
}

export const l = (en: string, zh: string): L10n => ({ en, zh })

export const ui = {
  chapters: l('Chapters', '章节'),
  chapter: l('Chapter', '章'),
  sandbox: l('9×9 Sandbox', '九路自由摆子'),
  sandboxNote: l('Place both colours freely and explore.', '黑白轮流，自由试下。'),
  close: l('Close', '关闭'),
  liberties: l('Liberty dots', '气点'),
  atari: l('Atari warning', '打吃提示'),
  sound: l('Sound', '声音'),
  confirmTap: l('Confirm each tap', '落子前确认'),
  confirmTapNote: l('First tap previews, second tap places.', '第一下预览，第二下落子。'),
  language: l('Language', '语言'),
  settings: l('Teaching aids', '教学辅助'),
  hint: l('Hint', '提示'),
  undo: l('Undo', '悔棋'),
  reset: l('Reset', '重来'),
  next: l('Next', '下一课'),
  continue: l('Continue', '继续'),
  pass: l('Pass', '停一手'),
  newGame: l('New game', '新对局'),
  coach: l('Coach hint', '指点一手'),
  black: l('Black', '黑'),
  white: l('White', '白'),
  prisoners: l('Prisoners', '提子'),
  yourTurn: l('Your turn. You play Black.', '轮到你了，你执黑。'),
  thinking: l('White is thinking…', '白方思考中…'),
  aiPassed: l('White passed. Pass too if the borders are closed.', '白方停一手。若边界已封好，你也可以停。'),
  scoring: l('Counting the board…', '正在数子…'),
  deadNote: l('Tap a group to mark it dead or alive.', '点一块棋，可改判死活。'),
  stones: l('Stones', '子'),
  territory: l('Territory', '空'),
  komi: l('Komi', '贴目'),
  total: l('Total', '合计'),
  blackWins: l('Black wins by', '黑胜'),
  whiteWins: l('White wins by', '白胜'),
  points: l('points', '目'),
  draw: l('A perfect tie', '平局'),
  toMoveBlack: l('Black to play', '轮到黑'),
  toMoveWhite: l('White to play', '轮到白'),
  count: l('Count', '数子'),
  suicide: l('No liberties — suicide', '无气禁入'),
  ko: l('Ko — play elsewhere first', '打劫不可立即回提'),
  engineError: l('The opponent stopped responding. Undo or start a new game.', '对手没有回应，请悔棋或重新开局。'),
  noHint: l('Nothing urgent is left, so passing is fine.', '没有要紧的地方了，可以停一手。'),
  board: l('Go board. Use arrow keys to move and Enter to place.', '围棋棋盘。方向键移动，回车落子。'),
  opponent: l('Opponent', '对手'),
  replay: l('Practise again', '再练一遍'),
  startOver: l('Clear board', '清空'),
  backToPlay: l('Back to play', '继续摆子'),
  cleared: l('Cleared', '已通过'),
  stepOf: l('Step', '第'),
  pressPass: l('Press Pass.', '请按“停一手”。'),
  confirmSpot: l('Tap the same point again to place.', '再点一次同一处，确认落子。'),
} satisfies Record<string, L10n>

/** One line explaining a coach suggestion. */
export function reasonText(r: HintReason): L10n {
  switch (r.kind) {
    case 'capture':
      return r.count === 1 ? l('This captures a stone.', '这一手可以提子。') : l(`This captures ${r.count} stones.`, `这一手可以提掉 ${r.count} 子。`)
    case 'save':
      return l('Your stones are in atari. This saves them.', '你的棋被打吃，这里可以救出。')
    case 'doubleAtari':
      return l('Double atari: White cannot save both.', '双打吃，白棋救不了两边。')
    case 'atari':
      return l('This leaves White with one liberty.', '打吃，白棋只剩一口气。')
    case 'cut':
      return l('This keeps White’s groups apart.', '切断，让白棋首尾不能相顾。')
    case 'connect':
      return l('This joins your groups into one.', '连上，两块棋合成一块。')
    case 'corner':
      return l('Early on, corners and sides are worth the most.', '开局先占角和边，效率最高。')
    case 'border':
      return l('This pushes the border your way.', '在交界处多占一点地。')
    case 'grow':
      return l('This makes your area bigger.', '这里可以扩大你的地盘。')
  }
}
