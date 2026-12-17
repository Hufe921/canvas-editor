import { describe, it, expect, afterEach, vi } from 'vitest'
import { createTestEditor, waitMacroTask } from '../../factories/editor'
import { ElementType } from '@/editor/dataset/enum/Element'

class MockImage {
  public onload: ((event: Event) => void) | null = null
  public onerror: ((event: Event) => void) | null = null
  public naturalWidth = 0
  public naturalHeight = 0
  public src = ''

  constructor() {
    mockImages.push(this)
  }

  public setAttribute() {}
}

const mockImages: MockImage[] = []

function getImageElement(ctx: ReturnType<typeof createTestEditor>) {
  return ctx.editor.command
    .getValue()
    .data.main.find(element => element.type === ElementType.IMAGE)
}

describe('图片命令', () => {
  let ctx: ReturnType<typeof createTestEditor>
  afterEach(() => {
    ctx?.destroy()
    mockImages.length = 0
    vi.unstubAllGlobals()
  })

  it('executeImage 插入图片不抛错', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    expect(() => {
      ctx.editor.command.executeImage({
        width: 100,
        height: 100,
        value: 'data:image/png;base64,test'
      })
    }).not.toThrow()
  })

  it('executeImage 不传宽高时按原始尺寸插入', async () => {
    vi.stubGlobal('Image', MockImage)
    const value = 'data:image/png;base64,unsized'
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeImage({ value })
    // 插入在图片加载完成后进行
    expect(getImageElement(ctx)).toBeUndefined()
    const image = mockImages.find(item => item.src === value)!
    image.naturalWidth = 120
    image.naturalHeight = 60
    image.onload!(new Event('load'))
    await waitMacroTask()
    expect(getImageElement(ctx)).toMatchObject({
      value,
      width: 120,
      height: 60
    })
  })

  it('executeReplaceImageElement 空操作不抛错', () => {
    ctx = createTestEditor()
    expect(() => {
      ctx.editor.command.executeReplaceImageElement('data:image/png;base64,new')
    }).not.toThrow()
  })

  it('executeSetImageCaption 空操作不抛错', () => {
    ctx = createTestEditor()
    expect(() => {
      ctx.editor.command.executeSetImageCaption({ value: 'caption' })
    }).not.toThrow()
  })
})
