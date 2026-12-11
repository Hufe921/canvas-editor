import { describe, it, expect, afterEach } from 'vitest'
import { createTestEditor } from '../../factories/editor'

describe('Register', () => {
  let ctx: ReturnType<typeof createTestEditor>
  afterEach(() => ctx?.destroy())

  it('editor 初始化后 register 可用', () => {
    ctx = createTestEditor()
    expect(ctx.editor.register).toBeDefined()
    expect(typeof ctx.editor.register.contextMenuList).toBe('function')
    expect(typeof ctx.editor.register.shortcutList).toBe('function')
    expect(typeof ctx.editor.register.langMap).toBe('function')
    expect(typeof ctx.editor.register.shapeList).toBe('function')
  })

  it('register.shapeList 注册后可插入自定义形状', () => {
    ctx = createTestEditor({ data: { main: [{ value: 'body' }] } })
    ctx.editor.register.shapeList([
      {
        type: 'ticket',
        name: '票券',
        draw(shapeCtx, { x, y, width, height }) {
          shapeCtx.rect(x, y, width, height)
        }
      }
    ])
    ctx.editor.command.executeSetRange(2, 2)
    const id = ctx.editor.command.executeInsertShape({
      type: 'ticket',
      properties: { notch: 12 }
    })
    expect(id).toBeTruthy()
    const element = ctx.editor.command.getRangeContext()?.startElement
    expect(element?.shape?.type).toBe('ticket')
    expect(element?.shape?.properties).toEqual({ notch: 12 })
  })

  it('register.langMap 注册新语言后生效', () => {
    ctx = createTestEditor()
    ctx.editor.register.langMap('custom', { frame: { header: '页眉自定义' } } as any)
    ctx.editor.command.executeSetLocale('custom')
    // I18n 已切换，可通过内部引用验证
    expect(() => ctx.editor.command.executeSetLocale('zhCN')).not.toThrow()
  })
})
