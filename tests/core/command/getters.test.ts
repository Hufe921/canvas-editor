import { describe, it, expect, afterEach } from 'vitest'
import { ControlType, ElementType, type IElement } from '@/editor'
import { createTestEditor } from '../../factories/editor'

describe('Getter 命令', () => {
  let ctx: ReturnType<typeof createTestEditor>
  afterEach(() => ctx?.destroy())

  it('getValue 返回数据结构', () => {
    ctx = createTestEditor()
    const value = ctx.editor.command.getValue()
    expect(value).toHaveProperty('data')
    expect(value.data).toHaveProperty('main')
  })

  it('getText 返回纯文本', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello' }])
    const text = ctx.editor.command.getText()
    expect(text.main).toContain('hello')
  })

  it('区域后有正文时，纯文本和 HTML 不重复区域末字符', () => {
    ctx = createTestEditor({
      data: [
        { value: '价款' },
        { type: ElementType.AREA, value: '', valueList: [{ value: '100' }] },
        { value: '元' }
      ]
    })
    const { command } = ctx.editor
    const html = document.createElement('div')
    html.innerHTML = command.getHTML().main
    expect(html.textContent).toBe('价款100元')
    expect(command.getText().main).toBe('价款100元')
    expect(command.getValue().data.main[1].valueList).toEqual([
      { value: '100' }
    ])
  })

  it('纯文本和 HTML 保留区域与表格相互嵌套的内容', () => {
    const area = (child: IElement): IElement => ({
      type: ElementType.AREA,
      value: '',
      valueList: [child]
    })
    const table = (child: IElement): IElement => ({
      type: ElementType.TABLE,
      value: '',
      trList: [
        { height: 42, tdList: [{ colspan: 1, rowspan: 1, value: [child] }] }
      ]
    })
    ctx = createTestEditor({
      data: [table(area({ value: '甲' })), area(table({ value: '乙' }))]
    })
    const { command } = ctx.editor
    const html = document.createElement('div')
    html.innerHTML = command.getHTML().main
    expect(html.textContent).toBe('甲乙')
    expect(command.getText().main.replace(/\s/g, '')).toBe('甲乙')
  })

  it('纯文本包含控件的所有格式片段，前后文本只输出一次', () => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            type: ControlType.TEXT,
            preText: '经办人',
            value: [{ value: '张' }, { value: '三', bold: true }],
            postText: '签字'
          }
        }
      ]
    })
    expect(ctx.editor.command.getText().main).toBe('经办人张三签字')
  })

  it('getHTML 返回 HTML 对象', () => {
    ctx = createTestEditor()
    const html = ctx.editor.command.getHTML()
    expect(html).toHaveProperty('header')
    expect(html).toHaveProperty('main')
    expect(html).toHaveProperty('footer')
  })

  it('getOptions 返回配置对象', () => {
    ctx = createTestEditor()
    const options = ctx.editor.command.getOptions()
    expect(options).toBeTruthy()
    expect(options).toHaveProperty('width')
  })

  it('getCursorPosition 返回位置对象', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello' }])
    ctx.editor.command.executeSetRange(3, 3)
    const pos = ctx.editor.command.getCursorPosition()
    expect(pos).toBeTruthy()
  })

  it.each([
    [0, 0, 0, 0],
    [3, 3, 1, 1],
    [4, 4, 1, 1],
    [6, 6, 2, 2],
    [3, 5, 1, 1],
    [1, 4, 0, 1]
  ])(
    'getRangeContext 段落边界 (%i, %i)',
    (start, end, startParagraphNo, endParagraphNo) => {
      ctx = createTestEditor({ data: [{ value: 'ab\ncd\nef' }] })
      ctx.editor.command.executeSetRange(start, end)
      expect(ctx.editor.command.getRangeContext()).toMatchObject({
        startRowNo: startParagraphNo,
        endRowNo: endParagraphNo,
        startParagraphNo,
        endParagraphNo
      })
    }
  )

  it('getPaperMargin 返回 4 长度数组', () => {
    ctx = createTestEditor()
    const margin = ctx.editor.command.getPaperMargin()
    expect(Array.isArray(margin)).toBe(true)
    expect(margin.length).toBe(4)
  })

  it('getRemainingContentHeight 返回数字', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello' }])
    const height = ctx.editor.command.getRemainingContentHeight()
    expect(typeof height).toBe('number')
  })

  it('getContainer 返回 DOM', () => {
    ctx = createTestEditor()
    const container = ctx.editor.command.getContainer()
    expect(container).toBeTruthy()
  })
})