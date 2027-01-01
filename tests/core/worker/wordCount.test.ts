import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { IElement } from '@/editor/interface/Element'
import { ElementType } from '@/editor/dataset/enum/Element'

describe('wordCount worker', () => {
  let handler: (evt: { data: IElement[] }) => void

  beforeAll(async () => {
    vi.stubGlobal('onmessage', null)
    await import('@/editor/core/worker/works/wordCount')
    handler = (globalThis as any).onmessage
  })

  afterEach(() => vi.unstubAllGlobals())

  function count(elementList: IElement[]): number {
    const postMessage = vi.fn()
    vi.stubGlobal('postMessage', postMessage)
    handler({ data: elementList })
    return postMessage.mock.calls[0][0]
  }

  const chars = (text: string, type?: ElementType): IElement[] =>
    text.split('').map(value => (type ? { value, type } : { value }))

  it('统计日期元素', () => {
    expect(
      count([...chars('Signed '), ...chars('2026-12-27', ElementType.DATE)])
    ).toBe(2)
  })

  it('制表符分隔前后单词', () => {
    expect(
      count([
        ...chars('Name'),
        { type: ElementType.TAB, value: '' },
        ...chars('Age')
      ])
    ).toBe(2)
  })

  const table: IElement = {
    type: ElementType.TABLE,
    value: '',
    trList: [
      { height: 42, tdList: [{ colspan: 1, rowspan: 1, value: chars('cat') }] }
    ]
  }

  it('跳过隐藏文字和表格', () => {
    expect(count([{ value: '甲' }, { value: '乙', hide: true }])).toBe(1)
    expect(count([{ ...table, hide: true }])).toBe(0)
    expect(count([{ ...table, area: { hide: true } }])).toBe(0)
  })

  it('表格末尾的单词与后续正文分开统计', () => {
    expect(count([table, ...chars('dog')])).toBe(2)
  })

  it('上下标与相邻文本视为同一单词', () => {
    expect(
      count([
        ...chars('10'),
        ...chars('6', ElementType.SUPERSCRIPT),
        ...chars(' H'),
        ...chars('2', ElementType.SUBSCRIPT),
        ...chars('O')
      ])
    ).toBe(2)
    expect(count(chars('注1', ElementType.SUPERSCRIPT))).toBe(2)
  })
})
