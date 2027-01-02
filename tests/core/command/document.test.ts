import { describe, it, expect, afterEach, vi } from 'vitest'
import { AreaMode } from '../../../src/editor/dataset/enum/Area'
import { EditorMode } from '../../../src/editor/dataset/enum/Editor'
import { ElementType } from '../../../src/editor/dataset/enum/Element'
import { TitleLevel } from '../../../src/editor/dataset/enum/Title'
import { createTestEditor } from '../../factories/editor'
import { TraceType } from '../../../src/editor/dataset/enum/Trace'

describe('文档级命令', () => {
  let ctx: ReturnType<typeof createTestEditor>
  afterEach(() => ctx?.destroy())

  it('executeSetValue 替换全部内容', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello' }])
    ctx.editor.command.executeSetValue({ main: [{ value: 'world' }] })
    expect(ctx.editor.command.getText().main).toContain('world')
  })

  it('同级单字标题分别取值，留痕删除第二个标题后合并正文', () => {
    const title = (id: string) => ({
      type: ElementType.TITLE,
      level: TitleLevel.FIRST,
      title: { conceptId: 'section' },
      value: '',
      valueList: [{ id, value: id }]
    })
    ctx = createTestEditor({
      data: [title('甲'), { value: '一' }, title('乙'), { value: '二' }],
      options: { trace: { disabled: false } }
    })
    const { command } = ctx.editor
    const read = () =>
      command.getTitleValue({ conceptId: 'section' })?.map(item => item.value)
    expect(read()).toEqual(['一', '二'])
    command.executeDeleteElementById({ id: '乙' })
    expect(read()).toEqual(['一二'])
  })

  it('插入和更新区域时复用同一份内容不影响其他区域', () => {
    ctx = createTestEditor({ data: [] })
    const { command } = ctx.editor
    const value = [{ value: '800' }]
    for (const id of ['a', 'b']) {
      command.executeInsertArea({ id, area: {}, value })
      command.executeSetAreaValue({ id, value })
    }
    const areas = command.getValue().data.main
    expect(areas.map(el => el.areaId)).toEqual(['a', 'b'])
    expect(command.getText().main).toBe('800800')
  })

  it('executeMode readonly 后 executeBold 被忽略', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello' }])
    ctx.editor.command.executeSelectAll()
    ctx.editor.command.executeMode(EditorMode.READONLY)
    ctx.editor.command.executeBold()
    const data = ctx.editor.command.getValue().data.main
    expect(data?.some((e: any) => e.bold)).toBe(false)
  })

  it('只读模式下文字整理不修改正文', () => {
    const value = '甲\n\n 乙'
    ctx = createTestEditor({
      data: [{ value }],
      options: { mode: EditorMode.READONLY }
    })
    ctx.editor.command.executeWordTool()
    expect(ctx.editor.command.getText().main).toBe(value)
  })

  it.each([
    [EditorMode.EDIT, AreaMode.READONLY, '甲\n乙丙\n\n 丁'],
    [EditorMode.READONLY, AreaMode.EDIT, '甲\n\n 乙丙\n丁'],
    [EditorMode.TRACE, AreaMode.EDIT, '甲\n\n 乙丙\n\n 丁']
  ] as const)(
    '文字整理仅修改可编辑内容（%s / %s）',
    (mode, areaMode, expected) => {
      ctx = createTestEditor({
        options: { mode },
        data: [
          { value: '甲\n\n 乙' },
          {
            type: ElementType.AREA,
            areaId: 'a',
            area: { mode: areaMode },
            value: '',
            valueList: [{ value: '丙\n\n 丁' }]
          }
        ]
      })
      const { command } = ctx.editor
      if (areaMode === AreaMode.EDIT) command.executeLocationArea('a')
      else command.executeSetRange(1, 1)
      command.executeWordTool()
      expect(command.getText().main).toBe(expected)
    }
  )

  it.each([true, false])('文字整理保留行内空格，留痕开启为 %s', trace => {
    ctx = createTestEditor({ data: [{ value: '甲\n\n  乙 丙' }] })
    const { command } = ctx.editor
    command.executeToggleTrace(trace)
    command.executeWordTool()
    expect(command.getText().main).toBe('甲\n乙 丙')
    const deleted = command
      .getValue()
      .data.main.filter(el => el.trace?.at(-1)?.type === TraceType.DELETED)
    expect(deleted.map(el => el.value).join('')).toBe(trace ? '\n  ' : '')
  })

  it('executePageScaleAdd / Recovery 改变 scale', () => {
    ctx = createTestEditor()
    const before = ctx.editor.command.getOptions().scale
    ctx.editor.command.executePageScaleAdd()
    const after = ctx.editor.command.getOptions().scale
    expect(after).toBeGreaterThan(before)
    ctx.editor.command.executePageScaleRecovery()
    expect(ctx.editor.command.getOptions().scale).toBe(before)
  })

  it('executePrint 不抛错', async () => {
    ctx = createTestEditor()
    await ctx.editor.command.executePrint()
    const iframeList = document.querySelectorAll('iframe')
    const iframe = iframeList[iframeList.length - 1]
    const contentWindow = iframe.contentWindow!
    const print = vi.fn()
    contentWindow.print = print
    await new Promise(resolve => setTimeout(resolve))
    expect(print).toHaveBeenCalledOnce()
    iframe.remove()
  })

  it.each([
    { type: ElementType.TITLE, level: TitleLevel.FIRST },
    { type: ElementType.HYPERLINK, url: 'https://example.com' },
    { type: ElementType.DATE, dateFormat: 'yyyy' }
  ])('按 ID 改色不拆分 $type', element => {
    const valueList = [{ id: 'label', value: '2026' }]
    ctx = createTestEditor({ data: [{ ...element, value: '', valueList }] })
    const { command } = ctx.editor
    command.executeUpdateElementById({
      id: 'label',
      properties: { color: 'red' }
    })
    expect(command.getValue().data.main).toMatchObject([
      { ...element, valueList: [{ value: '2026', color: 'red' }] }
    ])
  })

  it('更新和删除元素时同时匹配 id 和 conceptId', () => {
    ctx = createTestEditor({
      data: [
        { id: 'a', conceptId: 'price', value: '甲' },
        { id: 'b', conceptId: 'price', value: '乙' }
      ]
    })
    const { command } = ctx.editor
    const target = { id: 'a', conceptId: 'price' }
    command.executeUpdateElementById({ ...target, properties: { bold: true } })
    expect(command.getElementById(target)[0].bold).toBe(true)
    expect(command.getElementById({ id: 'b' })[0].bold).toBeFalsy()
    command.executeDeleteElementById(target)
    expect(command.getText().main).toBe('乙')
  })

  it('留痕开启时按 id 删除元素保留删除记录', () => {
    ctx = createTestEditor({
      data: [{ id: 'trace-delete', value: 'A' }],
      options: { trace: { disabled: false } }
    })

    ctx.editor.command.executeDeleteElementById({ id: 'trace-delete' })

    const element = ctx.editor.command
      .getValue({ extraPickAttrs: ['id'] })
      .data.main.find(item => item.id === 'trace-delete')
    expect(element?.trace?.at(-1)?.type).toBe(TraceType.DELETED)
  })

  it('#1406 readonly 下 setGroup / deleteGroup 仍生效', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello' }])
    ctx.editor.command.executeSelectAll()
    ctx.editor.command.executeMode(EditorMode.READONLY)
    expect(() => {
      ctx.editor.command.executeSetGroup()
    }).not.toThrow()
    expect(() => {
      ctx.editor.command.executeDeleteGroup('g1')
    }).not.toThrow()
  })
})
