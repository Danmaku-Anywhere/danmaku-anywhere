import { describe, expect, it } from 'vitest'
import { zCombinedDanmaku } from './index.js'

describe('zWevipDanmaku', () => {
  it('converts mode names to comment modes', () => {
    const entry = (mode: string) => {
      return [1.5, mode, '#ffffff', '', `${mode} text`, '', '', '25px']
    }

    const result = zCombinedDanmaku.parse({
      danmuku: [entry('right'), entry('top'), entry('bottom')],
    })

    expect(result).toEqual([
      { p: '1.5,1,16777215', m: 'right text' },
      { p: '1.5,5,16777215', m: 'top text' },
      { p: '1.5,4,16777215', m: 'bottom text' },
    ])
  })
})
