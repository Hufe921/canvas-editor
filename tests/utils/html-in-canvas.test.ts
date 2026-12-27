import { describe, it, expect, afterEach, vi } from 'vitest'
import { supportsHtmlInCanvas } from '@/editor/utils'

describe('supportsHtmlInCanvas', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('浏览器不支持时返回 false', () => {
    // jsdom 未实现该特性,content 属性不会反射到 IDL
    expect(supportsHtmlInCanvas()).toBe(false)
  })

  it('canvas.content 反射 content 属性时返回 true', () => {
    const canvas = document.createElement('canvas')
    Object.defineProperty(canvas, 'content', {
      get: () => canvas.getAttribute('content')
    })
    vi.spyOn(document, 'createElement').mockReturnValue(canvas)
    expect(supportsHtmlInCanvas()).toBe(true)
  })
})
