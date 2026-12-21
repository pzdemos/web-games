import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const m = html.match(/\/\*ENGINE-BEGIN\*\/([\s\S]*?)\/\*ENGINE-END\*\//);
if (!m) {
  console.error('FAIL: 未找到 /*ENGINE-BEGIN*/ /*ENGINE-END*/ 标记');
  process.exit(1);
}
const code = m[1];
// 说明：计划原文的 new Function('return (' + code + '; SudokuEngine)') 是 JS 语法错误
// （圆括号内不允许 const 等语句，只能放表达式），此处用等价写法：函数体执行标记内代码后返回 SudokuEngine。
let engine;
try {
  engine = new Function(code + '\n;return SudokuEngine;')();
} catch (e) {
  console.error('FAIL: 引擎求值失败 —', e.message);
  process.exit(1);
}

let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log(name + ' PASS');
  } catch (e) {
    failed++;
    console.log(name + ' FAIL: ' + e.message);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

/* 1) 确定性 */
check('1 确定性', () => {
  const id = engine.dailyId('2026-02-14');
  const a = engine.generate(id, 'medium');
  const b = engine.generate(id, 'medium');
  assert(JSON.stringify(a) === JSON.stringify(b), '同一 id 与难度两次生成结果不同');
  const c = engine.generate(id, 'hard');
  assert(JSON.stringify(a) !== JSON.stringify(c), '不同难度结果相同');
});

/* 2) 解有效性 + 3) 唯一解（共用 14 天的题） */
const days = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
const puzzles = [];
check('2 解有效性', () => {
  const unit = (arr) => arr.slice().sort().join('') === '123456789';
  for (const key of days) {
    const id = engine.dailyId(key);
    const p = engine.generate(id, engine.dailyDifficulty(key));
    const s = p.solution;
    for (let r = 0; r < 9; r++) assert(unit(s.slice(r * 9, r * 9 + 9)), key + ' 行 ' + r + ' 无效');
    for (let c = 0; c < 9; c++) assert(unit(s.filter((_, i) => i % 9 === c)), key + ' 列 ' + c + ' 无效');
    for (let br = 0; br < 3; br++) for (let bc = 0; bc < 3; bc++) {
      const cells = [];
      for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) cells.push(s[(br * 3 + dr) * 9 + bc * 3 + dc]);
      assert(unit(cells), key + ' 宫 ' + br + ',' + bc + ' 无效');
    }
    puzzles.push({ key, p });
  }
});
check('3 唯一解', () => {
  assert(puzzles.length === 14, '第 2 项未产出 14 题，无法校验');
  for (const { key, p } of puzzles) {
    assert(engine.countSolutions(p.givens.slice(), 2) === 1, key + ' (' + p.id + ') 解不唯一');
  }
});

/* 4) 提示数 */
check('4 提示数', () => {
  const target = { easy: 40, medium: 32, hard: 26 };
  for (const diff of ['easy', 'medium', 'hard']) {
    for (let i = 0; i < 5; i++) {
      const p = engine.generate('test-' + i, diff);
      const n = p.givens.filter((v) => v !== 0).length;
      assert(Math.abs(n - target[diff]) <= 1, diff + ' id=test-' + i + ' givens=' + n + '（目标 ' + target[diff] + '±1）');
    }
  }
});

/* 5) 映射 */
check('5 映射', () => {
  assert(engine.dailyDifficulty('2026-01-05') === 'easy', '2026-01-05 应为 easy');
  assert(engine.dailyDifficulty('2026-01-07') === 'medium', '2026-01-07 应为 medium');
  assert(engine.dailyDifficulty('2026-01-10') === 'hard', '2026-01-10 应为 hard');
  assert(engine.dailyDifficulty('2026-01-11') === 'hard', '2026-01-11 应为 hard');
  assert(engine.issueNumber('2004-11-12') === 1, '2004-11-12 期号应为 1');
});

if (failed) {
  console.error(failed + ' 项测试失败');
  process.exit(1);
}
console.log('ALL PASS');
