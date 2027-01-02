import { describe, it, expect, afterEach, vi } from 'vitest'
import {
  ControlComponent,
  ControlType
} from '../../../src/editor/dataset/enum/Control'
import { ElementType } from '../../../src/editor/dataset/enum/Element'
import { MoveDirection } from '../../../src/editor/dataset/enum/Observer'
import { TextDecorationStyle } from '../../../src/editor/dataset/enum/Text'
import { Draw } from '../../../src/editor/core/draw/Draw'
import { EventBus } from '../../../src/editor/core/event/eventbus/EventBus'
import { Listener } from '../../../src/editor/core/listener/Listener'
import { Override } from '../../../src/editor/core/override/Override'
import { mergeOption } from '../../../src/editor/utils/option'
import { formatElementList } from '../../../src/editor/utils/element'
import { createTestEditor } from '../../factories/editor'
import { CheckboxControl } from '../../../src/editor/core/draw/control/checkbox/CheckboxControl'
import { hitCheckbox } from '../../../src/editor/core/event/handlers/mousedown'
import { IElement } from '../../../src/editor/interface/Element'

describe('控件命令', () => {
  let ctx: ReturnType<typeof createTestEditor>
  afterEach(() => ctx?.destroy())

  const table = (...rows: IElement[][]): IElement => ({
    type: ElementType.TABLE,
    value: '',
    trList: rows.map(value => ({
      height: 42,
      tdList: [{ colspan: 1, rowspan: 1, value }]
    }))
  })

  const choice = (type: ControlType): IElement => ({
    type: ElementType.CONTROL,
    controlId: 'choice',
    value: '',
    control: {
      type,
      value: null,
      code: 'A',
      valueSets: [
        { code: 'A', value: '甲' },
        { code: 'B', value: '乙' }
      ]
    }
  })

  it('多选下拉按编码顺序和分隔符显示，重载后保持一致', () => {
    const field = choice(ControlType.SELECT)
    field.control = {
      ...field.control!,
      isMultiSelect: true,
      code: 'B,A',
      multiSelectDelimiter: '、'
    }
    ctx = createTestEditor({ data: [field] })
    const { command } = ctx.editor
    expect(command.getText().main).toBe('乙、甲')
    command.executeSetValue(command.getValue().data)
    expect(command.getText().main).toBe('乙、甲')
    expect(command.getControlValue({ id: 'choice' })?.[0]).toMatchObject({
      value: 'B,A',
      innerText: '乙、甲'
    })
    command.executeSetControlValue({ id: 'choice', value: 'A,B' })
    expect(command.getText().main).toBe('甲、乙')
    expect(command.getControlValue({ id: 'choice' })?.[0]?.value).toBe('A,B')
  })

  it('撤销和重做下拉选择时，文字与保存的编码一致', () => {
    ctx = createTestEditor({ data: [choice(ControlType.SELECT)] })
    const { command } = ctx.editor
    command.executeFocus()
    command.executeSetControlValue({ id: 'choice', value: 'B' })
    command.executeUndo()
    expect(command.getText().main).toBe('甲')
    expect(command.getValue().data.main[0].control?.code).toBe('A')
    command.executeRedo()
    expect(command.getText().main).toBe('乙')
    expect(command.getValue().data.main[0].control?.code).toBe('B')
  })

  it.each([
    [ControlType.CHECKBOX, 'B'],
    [ControlType.RADIO, 'B'],
    [ControlType.SELECT, 'invalid']
  ] as const)(
    '%s 批量赋值每个控件只通知一次，且一次撤销全部还原',
    (type, value) => {
      const note: IElement = {
        type: ElementType.CONTROL,
        value: '',
        controlId: 'note',
        control: { type: ControlType.TEXT, value: [{ value: '原' }] }
      }
      ctx = createTestEditor({ data: [choice(type), note] })
      const { command, eventBus } = ctx.editor
      const ids: string[] = []
      eventBus.on('controlContentChange', e => ids.push(e.controlId))
      command.executeFocus()
      command.executeSetControlValueList([
        { id: 'choice', value },
        { id: 'note', value: '改' }
      ])
      expect(ids).toEqual(['choice', 'note'])
      command.executeUndo()
      expect(command.getControlValue({ id: 'choice' })?.[0].value).toBe('A')
      expect(command.getControlValue({ id: 'note' })?.[0].value).toBe('原')
    }
  )

  it('表格和正文共用选项配置时可分别赋值、一起撤销', () => {
    const field = choice(ControlType.RADIO)
    const other = { ...field, controlId: 'other' }
    ctx = createTestEditor({ data: [table([field]), other] })
    const { command, eventBus } = ctx.editor
    const ids: string[] = []
    eventBus.on('controlContentChange', e => ids.push(e.controlId))
    command.executeFocus()
    command.executeSetControlValueList([
      { id: 'choice', value: 'B' },
      { id: 'other', value: '' }
    ])
    const read = (id: string) => command.getControlValue({ id })?.[0].value
    expect(ids).toEqual(['choice', 'other'])
    expect(read('choice')).toBe('B')
    expect(read('other')).toBeNull()
    command.executeUndo()
    expect(read('choice')).toBe('A')
    expect(read('other')).toBe('A')
  })

  it('executeInsertControl 插入文本控件不抛错', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    expect(() => {
      ctx.editor.command.executeInsertControl({
        value: '',
        control: {
          type: ControlType.TEXT,
          value: null
        }
      })
    }).not.toThrow()
  })

  it('executeInsertControl 插入带值的文本控件', () => {
    ctx = createTestEditor()
    ctx.editor.command.executeFocus()
    expect(() => {
      ctx.editor.command.executeInsertControl({
        value: '',
        control: {
          type: ControlType.TEXT,
          value: [{ value: '控件值' }]
        }
      })
    }).not.toThrow()
  })

  it('控件部分文字加粗后 getText 返回完整控件值', () => {
    ctx = createTestEditor({
      data: [
        { value: 'Name: ' },
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            type: ControlType.TEXT,
            value: [{ value: 'John Smith' }]
          }
        },
        { value: '.' }
      ]
    })
    const { command } = ctx.editor
    expect(command.getText().main).toBe('Name: John Smith.')
    // Smith
    command.executeSetRange(12, 17)
    expect(command.getRangeText()).toBe('Smith')
    command.executeBold()
    expect(command.getText().main).toBe('Name: John Smith.')
  })

  it('更新外层表格样式后仍能按原 ID 读写内表控件', () => {
    const inner = table([choice(ControlType.SELECT)])
    ctx = createTestEditor({ data: [{ ...table([inner]), id: 'outer' }] })
    const { command } = ctx.editor
    command.executeUpdateElementById({
      id: 'outer',
      properties: { borderColor: 'blue' }
    })
    expect(command.getValue().data.main[0].borderColor).toBe('blue')
    command.executeSetControlValue({ id: 'choice', value: 'B' })
    expect(command.getControlValue({ id: 'choice' })?.[0]?.value).toBe('B')
  })

  it('定位嵌套表格中的控件后只向内层控件输入', () => {
    const control: IElement = {
      type: ElementType.CONTROL,
      controlId: 'name',
      value: '',
      control: { type: ControlType.TEXT, value: [{ value: '甲' }] }
    }
    const inner = table([{ value: '表头' }], [control])
    ctx = createTestEditor({ data: [table([{ value: '外层' }, inner])] })
    const { command } = ctx.editor
    command.executeLocationControl('name')
    command.executeInsertElementList([{ value: '新' }])
    expect(command.getControlValue({ id: 'name' })?.[0].value).toBe('新甲')
    expect(command.getText().main.replace(/\s/g, '')).toBe('外层表头新甲')
  })

  it('executeSetControlValue 空操作不抛错', () => {
    ctx = createTestEditor()
    expect(() => {
      ctx.editor.command.executeSetControlValue({
        id: 'nonexistent',
        value: 'val'
      })
    }).not.toThrow()
  })

  it('双向跳转跳过隐藏和留痕删除的控件', () => {
    ctx = createTestEditor({
      options: { trace: { disabled: false } },
      data: ['a', 'b', 'c', 'd'].map(controlId => ({
        type: ElementType.CONTROL,
        controlId,
        value: '',
        control: {
          type: ControlType.TEXT,
          hide: controlId === 'b',
          value: [{ value: controlId }]
        }
      }))
    })
    const { command } = ctx.editor
    command.executeRemoveControl({ id: 'c' })
    command.executeLocationControl('a')
    command.executeJumpControl()
    command.executeInsertElementList([{ value: '新' }])
    expect(command.getControlValue({ id: 'd' })?.[0]?.value).toBe('新d')
    command.executeJumpControl({ direction: MoveDirection.UP })
    command.executeInsertElementList([{ value: '新' }])
    expect(command.getControlValue({ id: 'a' })?.[0]?.value).toBe('a新')
  })

  it('区域原样写回后保留表格内控件的 ID', () => {
    ctx = createTestEditor()
    const { command } = ctx.editor
    const value = [table([choice(ControlType.SELECT)])]
    command.executeInsertArea({ id: 'a', area: {}, value })
    const area = command.getAreaValue({ id: 'a' })!
    command.executeSetAreaValue({ id: 'a', value: area.value })
    expect(command.getControlValue({ id: 'choice' })?.[0]?.value).toBe('A')
  })

  it('定位留痕删除的控件后仍在原光标处输入', () => {
    ctx = createTestEditor({
      options: { trace: { disabled: false } },
      data: [
        { value: '前' },
        {
          type: ElementType.CONTROL,
          controlId: 'a',
          value: '',
          control: { type: ControlType.TEXT, value: [{ value: '甲' }] }
        },
        { value: '后' }
      ]
    })
    const { command } = ctx.editor
    command.executeRemoveControl({ id: 'a' })
    command.executeSetRange(0, 0)
    command.executeLocationControl('a')
    command.executeInsertElementList([{ value: '新' }])
    expect(command.getText().main).toBe('新前后')
    expect(command.getControlValue({ id: 'a' })).toEqual([])
  })

  it('同一字段赋值时跳过留痕删除的控件', () => {
    ctx = createTestEditor({
      options: { trace: { disabled: false } },
      data: ['a', 'b'].map(controlId => ({
        type: ElementType.CONTROL,
        controlId,
        value: '',
        control: { type: ControlType.TEXT, conceptId: 'name', value: null }
      }))
    })
    const { command } = ctx.editor
    command.executeRemoveControl({ id: 'a' })
    command.executeSetControlValue({ conceptId: 'name', value: '甲' })
    expect(command.getControlValue({ id: 'a' })).toEqual([])
    expect(command.getText().main).toBe('甲')
  })

  it('按区域读写嵌套表格控件，保留单元格内的独立区域', () => {
    const area = (areaId: string, child: IElement): IElement => ({
      type: ElementType.AREA,
      areaId,
      area: {},
      value: '',
      valueList: [child]
    })
    const field = choice(ControlType.SELECT)
    const other = area('inner', {
      ...choice(ControlType.SELECT),
      controlId: 'other'
    })
    ctx = createTestEditor({
      data: [area('outer', table([table([field, other])]))]
    })
    const { command } = ctx.editor
    const read = (areaId: string, id: string) =>
      command.getControlValue({ areaId, id })?.[0]?.value
    expect(read('outer', 'choice')).toBe('A')
    command.executeSetControlValue({ areaId: 'outer', value: 'B' })
    expect(read('outer', 'choice')).toBe('B')
    expect(read('inner', 'other')).toBe('A')
    command.executeSetValue(command.getValue().data)
    expect(read('outer', 'choice')).toBe('B')
    expect(read('inner', 'other')).toBe('A')
  })

  it('按区域和字段赋值只更新同时匹配的控件', () => {
    ctx = createTestEditor({
      data: ['A', 'B'].map(areaId => ({
        type: ElementType.AREA,
        areaId,
        area: {},
        value: '',
        valueList: ['name', 'age'].map(conceptId => ({
          type: ElementType.CONTROL,
          value: '',
          control: { type: ControlType.TEXT, conceptId, value: null }
        }))
      }))
    })
    const { command } = ctx.editor
    command.executeSetControlValue({
      areaId: 'A',
      conceptId: 'name',
      value: '甲'
    })
    const values = (conceptId: string) =>
      command.getControlValue({ conceptId })!.map(item => item.value)
    expect(values('name')).toEqual(['甲', null])
    expect(values('age')).toEqual([null, null])
  })

  it('executeSetControlValue isOverwrite 为 false 时不覆盖已有值', () => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            conceptId: 'overwrite-filled',
            type: ControlType.TEXT,
            value: [{ value: '旧值' }]
          }
        },
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            conceptId: 'overwrite-empty',
            type: ControlType.TEXT,
            value: null
          }
        }
      ]
    })

    ctx.editor.command.executeSetControlValueList([
      { conceptId: 'overwrite-filled', value: '新值', isOverwrite: false },
      { conceptId: 'overwrite-empty', value: '默认值', isOverwrite: false }
    ])

    const [filled] = ctx.editor.command.getControlValue({
      conceptId: 'overwrite-filled'
    })!
    const [empty] = ctx.editor.command.getControlValue({
      conceptId: 'overwrite-empty'
    })!

    expect(filled.value).toBe('旧值')
    expect(empty.value).toBe('默认值')
  })

  it('executeSetControlHighlight 空操作不抛错', () => {
    ctx = createTestEditor()
    expect(() => {
      ctx.editor.command.executeSetControlHighlight([
        { ruleList: [{ keyword: 'test' }] }
      ])
    }).not.toThrow()
  })

  it('control.minWidth 大于行宽时按多行计算高度', () => {
    ctx = createTestEditor({
      options: {
        width: 240,
        margins: [20, 20, 20, 20]
      }
    })
    const createControl = (minWidth: number): IElement[] => [
      {
        type: ElementType.CONTROL,
        value: '',
        control: {
          type: ControlType.TEXT,
          value: null,
          prefix: '\u200c',
          postfix: '\u200c',
          minWidth,
          underline: true
        }
      }
    ]

    const oneLineHeight = ctx.editor.command.executeComputeElementListHeight(
      createControl(120)
    )
    const wrappedHeight = ctx.editor.command.executeComputeElementListHeight(
      createControl(1000)
    )

    expect(wrappedHeight).toBeGreaterThan(oneLineHeight)
  })

  it('control.minWidth 跨行占位不写入控件值', () => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            type: ControlType.TEXT,
            value: [{ value: 'A' }],
            prefix: '\u200c',
            postfix: '\u200c',
            minWidth: 1000,
            underline: true
          }
        }
      ],
      options: {
        width: 240,
        margins: [20, 20, 20, 20]
      }
    })

    const control = ctx.editor.command.getValue().data.main[0].control

    expect(control?.value?.map(element => element.value)).toEqual(['A'])
  })

  it('hitCheckbox 取消不存在的 code 时不误删最后一个已选 code', () => {
    const element: IElement = {
      value: '',
      control: {
        type: ControlType.CHECKBOX,
        value: null,
        code: 'a,b'
      },
      checkbox: {
        value: true,
        code: 'x'
      }
    }
    const activeControl = new CheckboxControl(element, {} as any)
    const setSelect = vi
      .spyOn(activeControl, 'setSelect')
      .mockImplementation(() => undefined)
    const draw = {
      getControl: () => ({
        getActiveControl: () => activeControl
      })
    }

    hitCheckbox(element, draw as any)

    expect(setSelect).toHaveBeenCalledWith(['a', 'b'])
  })

  it.each([
    { preText: '', value: null },
    { preText: '日期：', value: [{ value: '2024-01-01' }] }
  ])('无占位符的日期控件连续赋值保留前文本“$preText”', initial => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.CONTROL,
          controlId: 'date',
          value: '',
          control: { type: ControlType.DATE, ...initial }
        }
      ]
    })
    const { command } = ctx.editor
    command.executeSetControlValue({ id: 'date', value: '2025-01-01' })
    const canvas = ctx.container.querySelector('canvas')!
    const fillText = vi.spyOn(canvas.getContext('2d')!, 'fillText')
    fillText.mockClear()
    command.executeSetControlValue({ id: 'date', value: '2025-01-02' })
    const text = fillText.mock.calls.map(call => call[0]).join('')
    fillText.mockRestore()
    expect(text).toContain(`${initial.preText}2025-01-02`)
  })

  it('留痕开启时日期控件连续改值不残留旧值字符', () => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            conceptId: 'date-trace',
            type: ControlType.DATE,
            value: [{ value: '2024-01-01' }]
          }
        }
      ],
      options: { trace: { disabled: false } }
    })

    ctx.editor.command.executeSetControlValue({
      conceptId: 'date-trace',
      value: '2025-02-02'
    })
    ctx.editor.command.executeSetControlValue({
      conceptId: 'date-trace',
      value: '2026-03-03'
    })

    const [controlValue] = ctx.editor.command.getControlValue({
      conceptId: 'date-trace'
    })!

    expect(controlValue.value).toBe('2026-03-03')
  })

  it('executeSetControlValue 空值清空控件时 placeholder 不重复', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const options = mergeOption({ width: 794, height: 1123 })
    const placeholder = '门诊编号'
    const main: IElement[] = [
      {
        type: ElementType.CONTROL,
        value: '',
        control: {
          conceptId: 'OutpatientId',
          groupId: 'ChestPainTimeManagement',
          type: ControlType.TEXT,
          value: null,
          placeholder
        }
      }
    ]
    formatElementList(main, {
      editorOptions: options,
      isForceCompensation: true
    })
    const draw = new Draw(
      container,
      options,
      { header: [{ value: '\n' }], main, footer: [{ value: '\n' }] },
      new Listener(),
      new EventBus(),
      new Override()
    )
    draw.render()

    const countPlaceholder = () =>
      draw
        .getOriginalElementList()
        .filter(
          element => element.controlComponent === ControlComponent.PLACEHOLDER
        ).length

    expect(countPlaceholder()).toBe(placeholder.length)

    // 空值清空（issue #1473）：旧 placeholder 应被替换而非叠加
    draw.getControl().setValueListById([
      {
        conceptId: 'OutpatientId',
        groupId: 'ChestPainTimeManagement',
        value: ''
      }
    ])

    expect(countPlaceholder()).toBe(placeholder.length)

    container.parentNode?.removeChild(container)
  })

  it('图片 placeholder 在设值时移除且清空后恢复', () => {
    const conceptId = 'ImagePlaceholder'
    const placeholder: IElement[] = [
      {
        type: ElementType.IMAGE,
        value: 'data:image/png;base64,placeholder',
        width: 120,
        height: 80
      }
    ]
    const container = document.createElement('div')
    document.body.appendChild(container)
    const options = mergeOption({ width: 794, height: 1123 })
    const main: IElement[] = [
      {
        type: ElementType.CONTROL,
        value: '',
        control: {
          conceptId,
          type: ControlType.TEXT,
          value: null,
          placeholder
        }
      }
    ]
    formatElementList(main, {
      editorOptions: options,
      isForceCompensation: true
    })
    const draw = new Draw(
      container,
      options,
      { header: [{ value: '\n' }], main, footer: [{ value: '\n' }] },
      new Listener(),
      new EventBus(),
      new Override()
    )
    draw.render()
    const getPlaceholderList = () =>
      draw
        .getOriginalElementList()
        .filter(
          element => element.controlComponent === ControlComponent.PLACEHOLDER
        )

    expect(getPlaceholderList()).toHaveLength(1)
    expect(draw.getValue().data.main[0].control?.value).toEqual([])

    draw.getControl().setValueListById([{ conceptId, value: '已填写' }])
    expect(getPlaceholderList()).toHaveLength(0)

    draw.getControl().setValueListById([{ conceptId, value: '' }])
    expect(getPlaceholderList()).toHaveLength(1)
    expect(getPlaceholderList()[0]).toMatchObject({
      type: ElementType.IMAGE,
      value: placeholder[0].value,
      width: 120,
      height: 80
    })
    expect(draw.getValue().data.main[0].control?.value).toEqual([])

    container.parentNode?.removeChild(container)
  })

  it('列举型控件选择值后保留下划线（issue #1530）', () => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.CONTROL,
          value: '',
          control: {
            conceptId: 'underline-select',
            type: ControlType.SELECT,
            value: null,
            placeholder: '有无',
            valueSets: [
              { value: '有', code: '1' },
              { value: '无', code: '0' }
            ]
          }
        }
      ]
    })

    ctx.editor.command.executeSetRange(0, 2)
    ctx.editor.command.executeUnderline({
      style: TextDecorationStyle.WAVY
    })
    ctx.editor.command.executeSetControlValue({
      conceptId: 'underline-select',
      value: '1'
    })

    const control = ctx.editor.command.getValue().data.main[0].control

    expect(control?.value?.[0]).toMatchObject({
      value: '有',
      underline: true,
      textDecoration: {
        style: TextDecorationStyle.WAVY
      }
    })
  })
})
