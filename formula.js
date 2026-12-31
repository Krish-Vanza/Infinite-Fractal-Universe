// A deliberately small scalar language. Only generated expressions reach GLSL.
const unary = new Set(['sin', 'cos', 'abs', 'sqrt', 'log', 'exp', 'floor', 'fract', 'sign', 'atan'])
const binary = new Set(['min', 'max', 'pow', 'mod'])
const variables = new Set(['x', 'y', 'z', 'r', 'n', 'k', 'p', 't'])
export function parseFormula(input) {
  if (input.length > 200) throw Error('Use 200 characters or fewer.')
  const tokens = input.toLowerCase().match(/\d*\.\d+|\d+\.?|[a-z]+|\S/g) || []
  if (tokens.length > 85) throw Error('Try a shorter expression.')
  let at = 0
  function need(expected) {
    if (tokens[at] !== expected) throw Error('Expected ' + expected + ' here.')
    at++
  }
  function atom() {
    const token = tokens[at++]
    if (token === undefined) throw Error('Expected a number, variable or function.')
    if (token === '-') return '(-' + atom() + ')'
    if (token === '(') {
      const a = expression()
      need(')')
      return '(' + a + ')'
    }
    if (variables.has(token)) return token
    if (token === 'pi') return '3.14159265'
    if (!isNaN(Number(token))) {
      if (Number(token) > 10000) throw Error('Numbers must be at most 10,000.')
      return Number(token).toExponential(8)
    }
    if (unary.has(token) || binary.has(token)) {
      need('(')
      let a = expression()
      if (binary.has(token)) {
        need(',')
        let b = expression()
        if (token === 'pow') {
          a = 'max(abs(' + a + '),0.00001)'
          b = 'clamp(' + b + ',-6.,6.)'
        }
        if (token === 'mod') b = 'denominator(' + b + ')'
        a += ',' + b
      } else if (token === 'log' || token === 'sqrt') a = 'max(abs(' + a + '),0.00001)'
      else if (token === 'exp') a = 'clamp(' + a + ',-12.,12.)'
      need(')')
      return token + '(' + a + ')'
    }
    throw Error('Unknown symbol “' + token + '”.')
  }
  const prec = { '+': 1, '-': 1, '*': 2, '/': 2 }
  function expression(level = 1) {
    let left = atom()
    while (prec[tokens[at]] >= level) {
      const op = tokens[at++]
      let right = expression(prec[op] + 1)
      if (op === '/') right = 'denominator(' + right + ')'
      left = '(' + left + op + right + ')'
    }
    return left
  }
  const result = expression()
  if (at !== tokens.length)
    throw Error('Unexpected “' + tokens[at] + '”. Check operators and parentheses.')
  return result
}
