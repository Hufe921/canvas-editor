import { describe, it, expect, afterEach, vi } from 'vitest'
import { createTestEditor, TestEditorContext } from '../factories/editor'
import { Highlight } from '@/editor/core/draw/richtext/Highlight'
import { ControlType } from '@/editor/dataset/enum/Control'
import { ElementType } from '@/editor/dataset/enum/Element'
import type { IElement } from '@/editor/interface/Element'

const control = (over: Record<string, any>): IElement => ({
  type: ElementType.CONTROL,
  value: '',
  controlId: over.controlId,
  control: { value: null, ...over } as any
})

describe('executeValidate', () => {
  let ctx: TestEditorContext
  afterEach(() => {
    ctx?.destroy()
    vi.restoreAllMocks()
  })

  it('必填未填 → 返回错误并高亮；clearValidate 清除', () => {
    const data = [
      control({
        controlId: 'c1',
        conceptId: 'name',
        type: ControlType.TEXT,
        required: true,
        preText: '姓名'
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    const result = ctx.editor.command.executeValidate()
    expect(result).toHaveLength(1)
    expect(result[0].controlId).toBe('c1')
    expect(result[0].control.preText).toBe('姓名')
    expect(result[0].errors[0]).toContain('必填')
    ctx.editor.command.executeClearValidate()
  })

  it('重复校验后清除错误色，保留每个字符原有的高亮', () => {
    const value = [
      { value: '甲', highlight: '#ff0000' },
      { value: '乙', highlight: '#FFECE8' },
      { value: '丙' }
    ]
    ctx = createTestEditor({
      data: [
        control({
          controlId: 'c1',
          type: ControlType.TEXT,
          value,
          validation: { minLength: 4 }
        })
      ]
    })
    const { command } = ctx.editor
    const original = command.getValue().data.main[0].control?.value
    const fill = vi.spyOn(Highlight.prototype, 'recordFillInfo')
    command.executeValidate()
    expect(command.getValue().data.main[0].control?.value).toEqual(original)
    command.executeValidate({ errorBackgroundColor: '#abcdef' })
    expect(fill.mock.calls.map(call => call[5])).toContain('#abcdef')
    fill.mockClear()
    command.executeClearValidate()
    expect(fill.mock.calls.map(call => call[5])).toContain('#ff0000')
    expect(command.getValue().data.main[0].control?.value).toEqual(original)
  })

  it('必填已填 → 通过', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.TEXT,
        required: true,
        value: [{ value: '张' }, { value: '三' }]
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    expect(ctx.editor.command.executeValidate()).toHaveLength(0)
  })

  it('隐藏控件豁免必填', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.TEXT,
        required: true,
        hide: true
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    expect(ctx.editor.command.executeValidate()).toHaveLength(0)
  })

  it('隐藏区域内的必填控件仅在区域显示后校验', () => {
    ctx = createTestEditor({
      data: [
        {
          type: ElementType.AREA,
          areaId: 'A',
          area: { hide: true },
          value: '',
          valueList: [control({ type: ControlType.TEXT, required: true })]
        }
      ]
    })
    const { command } = ctx.editor
    expect(command.executeValidate()).toHaveLength(0)
    command.executeSetAreaProperties({ id: 'A', properties: { hide: false } })
    expect(command.executeValidate()).toHaveLength(1)
  })

  it('留痕时清空值仍需校验，删除整个控件后才豁免', () => {
    ctx = createTestEditor({
      options: { trace: { disabled: false } },
      data: [
        control({
          type: ControlType.TEXT,
          conceptId: 'name',
          required: true,
          value: [{ value: '甲' }]
        })
      ]
    })
    const { command } = ctx.editor
    command.executeSetControlValue({ conceptId: 'name', value: null })
    expect(command.executeValidate()).toHaveLength(1)
    command.executeRemoveControl({ conceptId: 'name' })
    expect(command.executeValidate()).toHaveLength(0)
  })

  it('文本长度规则', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.TEXT,
        value: [{ value: 'a' }],
        validation: { minLength: 2, maxLength: 5 }
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    const result = ctx.editor.command.executeValidate()
    expect(result[0].errors[0]).toContain('2')
  })

  it('数值范围', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.NUMBER,
        value: [{ value: '120' }],
        validation: { max: 100 }
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    expect(ctx.editor.command.executeValidate()).toHaveLength(1)
  })

  it('日期范围（含 today 关键字）', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.DATE,
        value: [{ value: '2020-01-01' }],
        validation: { minDate: '2024-01-01' }
      }),
      control({
        controlId: 'c2',
        type: ControlType.DATE,
        value: [{ value: '2999-01-01' }],
        validation: { maxDate: 'today' }
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    expect(ctx.editor.command.executeValidate()).toHaveLength(2)
  })

  describe('日期边界', () => {
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllEnvs()
    })

    const validateDate = (
      value: string,
      validation: Record<string, string>,
      dateFormat?: string
    ) => {
      ctx = createTestEditor({
        data: {
          header: [],
          main: [
            control({
              controlId: 'c1',
              type: ControlType.DATE,
              value: [{ value }],
              dateFormat,
              validation
            })
          ],
          footer: []
        }
      })
      return ctx.editor.command.executeValidate()
    }

    it.each(['Asia/Shanghai', 'America/New_York'])(
      'today 按本地日期比较（%s）',
      timeZone => {
        vi.stubEnv('TZ', timeZone)
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date(2026, 9, 19, 12))
        const validation = { minDate: 'today', maxDate: 'today' }
        expect(validateDate('2026-10-19', validation)).toHaveLength(0)
        ctx.destroy()
        expect(validateDate('2026-10-18', validation)).toHaveLength(1)
        ctx.destroy()
        expect(validateDate('2026-10-20', validation)).toHaveLength(1)
      }
    )

    it.each([
      ['2025-13-40', 'yyyy-MM-dd'],
      ['2025-02-29', 'yyyy-MM-dd'],
      ['2025-02-30', undefined]
    ])('无效日期 %s 不通过范围校验', (value, format) => {
      const validation = { minDate: '2025-01-01', maxDate: '2025-12-31' }
      expect(validateDate(value, validation, format)[0]?.errors).toEqual([
        '请输入有效日期'
      ])
    })

    it('闰年 2 月 29 日通过校验', () => {
      const validation = { maxDate: '2024-02-29' }
      expect(validateDate('2024-02-29', validation, 'yyyy-MM-dd')).toEqual([])
    })

    it('maxDate 包含当天全部时间', () => {
      const validation = { maxDate: '2026-10-19' }
      expect(validateDate('2026-10-19 23:59:59', validation)).toHaveLength(0)
      ctx.destroy()
      expect(validateDate('2026-10-20 00:00:00', validation)).toHaveLength(1)
    })

    it('按 dateFormat 解析控件值', () => {
      const validation = { minDate: '2026-10-01', maxDate: '2026-10-19' }
      const format = 'yyyy年MM月dd日'
      expect(validateDate('2026年10月19日', validation, format)).toHaveLength(0)
      ctx.destroy()
      expect(validateDate('2026年09月30日', validation, format)).toHaveLength(1)
      ctx.destroy()
      expect(validateDate('2026年10月20日', validation, format)).toHaveLength(1)
    })
  })

  it('多选数量', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.CHECKBOX,
        code: '1',
        valueSets: [
          { value: 'a', code: '1' },
          { value: 'b', code: '2' }
        ],
        validation: { minChecked: 2 }
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    expect(ctx.editor.command.executeValidate()).toHaveLength(1)
  })

  it('select 必填校验基于 code', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.SELECT,
        required: true,
        code: null,
        valueSets: [{ value: '有', code: '1' }]
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    expect(ctx.editor.command.executeValidate()).toHaveLength(1)
  })

  it('校验文案支持国际化覆盖（register.langMap）', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.TEXT,
        required: true,
        validation: { minLength: 2 }
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    ctx.editor.register.langMap('zhCN', {
      validate: {
        required: 'CUSTOM_REQUIRED',
        minLength: 'CUSTOM_MIN_{min}'
      }
    })
    const result = ctx.editor.command.executeValidate()
    expect(result[0].errors[0]).toBe('CUSTOM_REQUIRED')
    // 必填已填时校验长度规则，参数插值生效
    ctx.editor.command.executeSetControlValue({ id: 'c1', value: 'a' })
    const result2 = ctx.editor.command.executeValidate()
    expect(result2[0].errors[0]).toBe('CUSTOM_MIN_2')
  })

  it('validation.message 优先级高于国际化文案', () => {
    const data = [
      control({
        controlId: 'c1',
        type: ControlType.TEXT,
        required: true,
        validation: { message: '请填写此字段' }
      })
    ]
    ctx = createTestEditor({ data: { header: [], main: data, footer: [] } })
    const result = ctx.editor.command.executeValidate()
    expect(result[0].errors[0]).toBe('请填写此字段')
  })
})
