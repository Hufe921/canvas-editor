import { describe, it, expect, afterEach } from 'vitest'
import { AreaMode } from '@/editor/dataset/enum/Area'
import { ControlState, ControlType } from '@/editor/dataset/enum/Control'
import { EditorMode, EditorZone } from '@/editor/dataset/enum/Editor'
import { ElementType } from '@/editor/dataset/enum/Element'
import { TraceType } from '@/editor/dataset/enum/Trace'
import { createTestEditor } from '../../factories/editor'

describe('搜索替换命令', () => {
  let ctx: ReturnType<typeof createTestEditor>
  afterEach(() => ctx?.destroy())

  it.each([
    ['cat cat', 0, 3, 'cat', 'X cat'],
    ['cat cat', 4, 7, 'cat', 'cat X'],
    ['A👍🏻B', 1, 2, '.', 'AXB']
  ] as const)(
    '只替换 %s 中选中的文字，支持撤销重做',
    (text, start, end, keyword, expected) => {
      ctx = createTestEditor({ data: [{ value: text }] })
      const { command } = ctx.editor
      command.executeSetRange(start, end)
      command.executeSearch(keyword, {
        isLimitSelection: true,
        isRegEnable: true
      })
      expect(command.getSearchNavigateInfo()?.count).toBe(1)
      command.executeReplace('X')
      command.executeReplace('Y')
      expect(command.getText().main).toBe(expected)
      command.executeUndo()
      expect(command.getText().main).toBe(text)
      command.executeRedo()
      expect(command.getText().main).toBe(expected)
    }
  )

  it('只读模式下从可编辑区域替换不影响区域外正文', () => {
    ctx = createTestEditor({
      options: { mode: EditorMode.READONLY },
      data: [
        { value: 'cat ' },
        {
          type: ElementType.AREA,
          value: '',
          area: { mode: AreaMode.EDIT },
          valueList: [{ value: 'cat' }]
        }
      ]
    })
    const { command } = ctx.editor
    const { startIndex } = command.getKeywordRangeList('cat')[1]
    command.executeSetRange(startIndex, startIndex)
    command.executeSearch('cat')
    command.executeReplace('dog')
    expect(command.getText().main).toBe('cat dog')
  })

  it.each([ControlType.RADIO, ControlType.CHECKBOX])(
    '替换正文时保留 %s 控件的选项文字',
    type => {
      ctx = createTestEditor({
        data: [
          { value: '同意 ' },
          {
            type: ElementType.CONTROL,
            value: '',
            control: {
              type,
              code: 'Y',
              value: null,
              valueSets: [{ code: 'Y', value: '同意' }]
            }
          }
        ]
      })
      const { command } = ctx.editor
      command.executeSearch('同意')
      command.executeReplace('拒绝')
      expect(command.getText().main).toBe('拒绝 同意')
    }
  )

  it('批量替换每个控件只通知一次，清空后恢复占位符', () => {
    ctx = createTestEditor({
      data: ['猫猫', '猫', '小猫'].map((value, index) => ({
        type: ElementType.CONTROL,
        value: '',
        control: {
          type: ControlType.TEXT,
          conceptId: String(index),
          value: [{ value }],
          placeholder: '请输入'
        }
      }))
    })
    const { command, eventBus } = ctx.editor
    const changes: string[] = []
    eventBus.on('controlContentChange', ({ control }) => {
      const value = control.value?.map(el => el.value).join('')
      changes.push(`${control.conceptId}=${value}`)
    })
    command.executeSearch('猫')
    command.executeReplace('小狗')
    expect(changes.sort()).toEqual(['0=小狗小狗', '1=小狗', '2=小小狗'])

    changes.length = 0
    command.executeSearch('小狗')
    command.executeReplace('')
    expect(changes.sort()).toEqual(['0=', '1=', '2=小'])
    expect(command.getKeywordRangeList('请输入')).toHaveLength(2)
    command.executeUndo()
    expect(command.getKeywordRangeList('请输入')).toHaveLength(0)
    expect(command.getKeywordRangeList('小狗')).toHaveLength(4)
    command.executeRedo()
    expect(command.getKeywordRangeList('请输入')).toHaveLength(2)
  })

  it.each(['李四', ''])('全文替换为“%s”后控件失焦返回最新值', value => {
    ctx = createTestEditor({
      data: [
        { value: '张三 ' },
        {
          type: ElementType.CONTROL,
          value: '',
          control: { type: ControlType.TEXT, value: [{ value: '张三' }] }
        }
      ]
    })
    const { command, eventBus } = ctx.editor
    let inactiveValue: string | undefined
    eventBus.on('controlChange', ({ state, control }) => {
      if (state === ControlState.INACTIVE) {
        inactiveValue = control.value?.map(el => el.value).join('')
      }
    })
    const { startIndex } = command.getKeywordRangeList('张三')[1]
    command.executeSetRange(startIndex, startIndex)
    command.executeSearch('张三')
    command.executeReplace(value)
    expect(inactiveValue).toBe(value)
  })

  it('选区改变或切换页眉后不复用旧匹配', () => {
    ctx = createTestEditor({
      data: {
        header: [{ value: 'ABCDEF' }],
        main: [{ value: 'cat cat' }],
        footer: []
      }
    })
    const { command } = ctx.editor
    command.executeSetRange(0, 7)
    command.executeSearch('cat', { isLimitSelection: true })
    command.executeSetRange(0, 3)
    expect(command.getSearchNavigateInfo()?.count).toBe(1)
    command.executeSearch('cat')
    command.executeSetZone(EditorZone.HEADER)
    command.executeReplace('X')
    expect(command.getText().header).toBe('ABCDEF')
  })

  it('无效正则不影响后续搜索，正则不能跨越图片、换行和隐藏文字', () => {
    ctx = createTestEditor({
      data: [
        { value: 'A' },
        { type: ElementType.IMAGE, width: 10, height: 10, value: 'image' },
        { value: 'B\nA\nB\nA' },
        { value: 'x', hide: true },
        { value: 'B' }
      ]
    })
    const { command } = ctx.editor
    for (const pattern of ['[', 'A.B']) {
      command.executeSearch(pattern, { isRegEnable: true })
      expect(command.getSearchNavigateInfo()).toBeNull()
    }
    command.executeSearch('^A', { isRegEnable: true })
    expect(command.getSearchNavigateInfo()?.count).toBe(3)
    command.executeSearch('.', { isRegEnable: true })
    expect(command.getSearchNavigateInfo()?.count).toBe(6)
  })

  it('executeSearch 不抛错', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello world' }])
    expect(() => {
      ctx.editor.command.executeSearch('world')
    }).not.toThrow()
  })

  it('正则搜索导航按实际匹配长度计算', () => {
    ctx = createTestEditor({
      data: {
        header: [],
        main: [{ value: 'hi hello hey' }, { value: '\n' }],
        footer: []
      }
    })

    ctx.editor.command.executeSearch('h\\w+', { isRegEnable: true })
    ctx.editor.command.executeSearchNavigateNext()

    expect(ctx.editor.command.getSearchNavigateInfo()).toEqual({
      index: 1,
      count: 3
    })

    ctx.editor.command.executeSearchNavigatePre()

    expect(ctx.editor.command.getSearchNavigateInfo()).toEqual({
      index: 3,
      count: 3
    })
  })

  it('首次替换指定匹配后可撤销并恢复格式', () => {
    ctx = createTestEditor({
      data: [{ value: 'cat c' }, { value: 'at', bold: true }]
    })
    const { command } = ctx.editor
    const before = command.getValue().data.main
    command.executeSearch('cat')
    command.executeReplace('fox', { index: 1 })
    expect(command.getText().main).toBe('cat fox')
    command.executeUndo()
    expect(command.getValue().data.main).toEqual(before)
  })

  it('executeReplace 不抛错', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    ctx.editor.command.executeInsertElementList([{ value: 'hello world' }])
    expect(() => {
      ctx.editor.command.executeReplace('planet')
    }).not.toThrow()
  })

  it.each([
    ['\\S+', 'alpha 123 beta', 3, '_ _ _'],
    ['\\D+', 'ab12cd34', 2, '_12_34'],
    ['b\\W+', 'ab!12?cd', 1, 'a_12?cd']
  ] as const)('忽略大小写保留正则 %s 的含义', (pattern, text, count, expected) => {
    ctx = createTestEditor({ data: [{ value: text }] })

    ctx.editor.command.executeSearch(pattern, { isRegEnable: true })

    expect(ctx.editor.command.getSearchNavigateInfo()).toEqual({
      index: 0,
      count
    })

    ctx.editor.command.executeReplace('_')

    expect(ctx.editor.command.getText().main).toBe(expected)
  })

  it.each([
    [true, true, 3, '_ _ _'],
    [true, false, 1, '_ alpha ALPHA'],
    [false, true, 3, '_ _ _'],
    [false, false, 1, '_ alpha ALPHA']
  ] as const)(
    '搜索大小写选项生效（正则 %s，忽略大小写 %s）',
    (isRegEnable, isIgnoreCase, count, expected) => {
      ctx = createTestEditor({ data: [{ value: 'Alpha alpha ALPHA' }] })

      ctx.editor.command.executeSearch('Alpha', { isRegEnable, isIgnoreCase })

      expect(ctx.editor.command.getSearchNavigateInfo()).toEqual({
        index: 0,
        count
      })

      ctx.editor.command.executeReplace('_')

      expect(ctx.editor.command.getText().main).toBe(expected)
    }
  )

  it('正则忽略大小写时保留原文的匹配位置', () => {
    ctx = createTestEditor({ data: [{ value: 'İabc' }] })

    ctx.editor.command.executeSearch('ABC', { isRegEnable: true })
    ctx.editor.command.executeReplace('_')

    expect(ctx.editor.command.getText().main).toBe('İ_')
  })

  it.each([
    ['ABC', 'İ_'],
    ['İ', '_abc']
  ])('普通搜索忽略大小写时保留元素位置：%s', (keyword, expected) => {
    ctx = createTestEditor({ data: [{ value: 'İabc' }] })

    ctx.editor.command.executeSearch(keyword)
    ctx.editor.command.executeReplace('_')

    expect(ctx.editor.command.getText().main).toBe(expected)
  })

  it('替换表情符号之后的文本', () => {
    ctx = createTestEditor({ data: [{ value: '👍🏻 cat 😀 cat dog' }] })

    ctx.editor.command.executeSearch('cat')
    ctx.editor.command.executeReplace('fox')

    expect(ctx.editor.command.getText().main).toBe('👍🏻 fox 😀 fox dog')
  })

  it('留痕开启时删除标记落在表情符号之后的匹配文本上', () => {
    ctx = createTestEditor({
      data: [{ value: '👍🏻 cat 😀 cat dog' }],
      options: { trace: { disabled: false } }
    })

    ctx.editor.command.executeSearch('cat')
    ctx.editor.command.executeReplace('fox')

    const deletedText = ctx.editor.command
      .getValue()
      .data.main.filter(e => e.trace?.some(t => t.type === TraceType.DELETED))
      .map(e => e.value)
      .join('')
    expect(deletedText).toBe('catcat')
    expect(ctx.editor.command.getSearchNavigateInfo()).toBeNull()
  })

  it.each([true, false])('留痕 %s 时清空单元格并跳过受保护内容', trace => {
    ctx = createTestEditor({
      data: [
        { value: 'cat' },
        {
          id: 't',
          type: ElementType.TABLE,
          value: '',
          colgroup: [{ width: 150 }, { width: 150 }],
          trList: [
            {
              height: 42,
              tdList: [true, false].map(disabled => ({
                colspan: 1,
                rowspan: 1,
                disabled,
                value: [{ value: 'cat' }]
              }))
            }
          ]
        }
      ]
    })
    const { command } = ctx.editor
    command.executeToggleTrace(trace)
    const before = command.getValue().data.main
    command.executeSetPositionContext(command.getKeywordRangeList('cat')[2])
    command.executeSetRange(0, 0, 't', 0, 1, 0, 0)
    command.executeSearch('cat', { isLimitSelection: true })
    expect(command.getSearchNavigateInfo()).toBeNull()
    command.executeSetRange(0, 3)
    command.executeReplace('')
    expect(command.getText().main.match(/cat/g)).toHaveLength(2)
    command.executeUndo()
    expect(command.getValue().data.main).toEqual(before)

    command.executeSearch('cat')
    command.executeReplace('X')
    expect(command.getText().main.trim().split(/\s+/)).toEqual([
      'X',
      'cat',
      'X'
    ])
    command.executeUndo()
    expect(command.getValue().data.main).toEqual(before)
  })

  it('替换表格内表情符号之后的文本', () => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.TABLE,
          value: '',
          colgroup: [{ width: 200 }],
          trList: [
            {
              height: 42,
              tdList: [
                { colspan: 1, rowspan: 1, value: [{ value: '😀 cat dog' }] }
              ]
            }
          ]
        }
      ]
    })

    ctx.editor.command.executeSearch('cat')
    ctx.editor.command.executeReplace('fox')

    expect(ctx.editor.command.getText().main).toContain('😀 fox dog')
  })

  it('搜索与替换表情符号时按完整字符处理', () => {
    ctx = createTestEditor({ data: [{ value: 'a😀b' }] })

    ctx.editor.command.executeSearch('😀')
    ctx.editor.command.executeReplace('👍🏻!')

    expect(ctx.editor.command.getText().main).toBe('a👍🏻!b')
    const range = ctx.editor.command.getRange()
    expect(range.startIndex).toBe(3)
    expect(range.endIndex).toBe(3)
  })

  it('留痕开启时替换为空字符串不产生非法光标', () => {
    ctx = createTestEditor({
      data: {
        header: [],
        main: [{ value: 'hello' }, { value: '\n' }],
        footer: []
      },
      options: { trace: { disabled: false } }
    })

    ctx.editor.command.executeSearch('hello')

    expect(() => {
      ctx.editor.command.executeReplace('')
    }).not.toThrow()

    const range = ctx.editor.command.getRange()
    expect(range.startIndex).toBeGreaterThanOrEqual(0)
    expect(range.endIndex).toBeGreaterThanOrEqual(0)
  })
})
