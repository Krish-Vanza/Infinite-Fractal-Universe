import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFormula} from '../formula.js'
import {orbit,zoomAt} from '../camera.js'
import {preset,worlds,palettes} from '../engine.js'

test('scalar language respects precedence and guards division',()=>{
  assert.equal(parseFormula('x+y*z'),'(x+(y*z))')
  assert.equal(parseFormula('x / -y'),'(x/denominator((-y)))')
  assert.match(parseFormula('k+pow(sin(r*t),2.5)'),/pow\(max\(abs\(sin/)
  assert.equal(parseFormula('PI'),'3.14159265')
})
test('reject malformed, unbounded or non-mathematical input',()=>{
  for(const s of ['', 'x**y','t+', 'k; discard', 'void main(){}','r=0', 'sin(y,z)', 'cos(x', 'console.log()', 'x+'.repeat(120)+'y','10001'])assert.throws(()=>parseFormula(s))
})
test('repeated zoom cycles cross the seam in both directions',()=>{
  const s=preset(0)
  for(let i=0;i<700;i++)zoomAt(s,1)
  assert.equal(s.zoom,1)
  assert.equal(s.cycle,100)
  for(let i=0;i<700;i++)zoomAt(s,-1)
  assert.equal(s.zoom,1)
  assert.equal(s.cycle,0)
  zoomAt(s,-2)
  assert.equal(s.zoom,.54)
})
test('zoom anchors the chosen point and landscape pitch is bounded',()=>{
  const s=preset(1)
  zoomAt(s,1,[.25,-.125])
  assert.deepEqual(s.offset,[.125,-.0625])
  orbit(s,1,5)
  assert.equal(s.pitch,-.59)
})
test('each world has valid independent defaults',()=>{
  for(const i of worlds.keys()){
    const s=preset(i)
    assert.ok(palettes[s.palette])
    assert.notEqual(s.offset,preset(i).offset)
    assert.equal(parseFormula(s.expression),'k')
  }
})
