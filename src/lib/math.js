/**
 * 数学表达式解析器
 * 支持：+ - * / ( ) 和小数
 * 不支持：负数开头的一元运算、函数、变量
 */
export function evalExpr(input) {
  if (input == null) return { ok: false, value: NaN, error: '' }
  const trimmed = String(input).trim()
  if (!trimmed) return { ok: false, value: NaN, error: '' }

  // 白名单字符
  if (!/^[\d+\-*/().\s]+$/.test(trimmed)) {
    return { ok: false, value: NaN, error: '包含非法字符' }
  }
  // 不能以运算符或右括号开头（除了一元 - / +）
  if (/^[*/)]/.test(trimmed)) {
    return { ok: false, value: NaN, error: '表达式格式错误' }
  }
  // 括号配对
  let depth = 0
  for (const c of trimmed) {
    if (c === '(') depth++
    if (c === ')') depth--
    if (depth < 0) return { ok: false, value: NaN, error: '括号不匹配' }
  }
  if (depth !== 0) return { ok: false, value: NaN, error: '括号不匹配' }

  try {
    const tokens = tokenize(trimmed)
    if (tokens.length === 0) return { ok: false, value: NaN, error: '空表达式' }
    let pos = 0

    const peek = () => tokens[pos]
    const eat = () => tokens[pos++]

    function parseExpr() {
      let left = parseTerm()
      while (peek() && (peek().value === '+' || peek().value === '-')) {
        const op = eat().value
        const right = parseTerm()
        left = op === '+' ? left + right : left - right
      }
      return left
    }

    function parseTerm() {
      let left = parseFactor()
      while (peek() && (peek().value === '*' || peek().value === '/')) {
        const op = eat().value
        const right = parseFactor()
        if (op === '/' && right === 0) throw new Error('除数不能为 0')
        left = op === '*' ? left * right : left / right
      }
      return left
    }

    function parseFactor() {
      const t = peek()
      if (!t) throw new Error('表达式不完整')
      if (t.value === '(') {
        eat()
        const v = parseExpr()
        const close = peek()
        if (!close || close.value !== ')') throw new Error('括号不匹配')
        eat()
        return v
      }
      if (t.type === 'num') {
        eat()
        return t.value
      }
      // 一元 + / -
      if (t.value === '+' || t.value === '-') {
        eat()
        const v = parseFactor()
        return t.value === '-' ? -v : v
      }
      throw new Error('期望数字')
    }

    const result = parseExpr()
    if (pos < tokens.length) throw new Error('表达式不完整')
    if (!isFinite(result)) throw new Error('结果无效')

    // 保留 2 位小数
    const rounded = Math.round(result * 100) / 100
    return { ok: true, value: rounded, error: '' }
  } catch (e) {
    return { ok: false, value: NaN, error: e.message || '表达式错误' }
  }
}

function tokenize(input) {
  const tokens = []
  let i = 0
  while (i < input.length) {
    const c = input[i]
    if (/\s/.test(c)) { i++; continue }
    if (/[0-9.]/.test(c)) {
      let j = i
      while (j < input.length && /[0-9.]/.test(input[j])) j++
      const raw = input.slice(i, j)
      if ((raw.match(/\./g) || []).length > 1) throw new Error('数字格式错误')
      if (raw === '.') throw new Error('数字格式错误')
      tokens.push({ type: 'num', value: parseFloat(raw) })
      i = j
    } else if ('+-*/()'.includes(c)) {
      tokens.push({ type: 'op', value: c })
      i++
    } else {
      throw new Error('非法字符')
    }
  }
  return tokens
}

/**
 * 判断字符串是否包含运算符
 */
export const hasOperator = (s) => /[+\-*/]/.test(String(s || '').replace(/^-/, ''))
