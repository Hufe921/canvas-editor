import { describe, it, expect, afterEach } from 'vitest'
import { createTestEditor, TestEditorContext } from '../../factories/editor'
import { ControlType } from '@/editor/dataset/enum/Control'
import { ElementType } from '@/editor/dataset/enum/Element'
import type { IControl, IControlNumberFormat } from '@/editor/interface/Control'
import type { IElement } from '@/editor/interface/Element'
import { isElementTraceDeleted } from '@/editor/utils/element'

const EN = { thousandsSeparator: ',', decimalPlaces: 2 }
const DE = { thousandsSeparator: '.', decimalSeparator: ',' }

const numberControl = (
  id: string,
  value: string | null,
  format?: IControlNumberFormat,
  extra: Partial<IControl> = {}
): IElement => ({
  type: ElementType.CONTROL,
  value: '',
  controlId: id,
  control: {
    type: ControlType.NUMBER,
    placeholder: '数值',
    prefix: '{',
    postfix: '}',
    value: value ? [{ value }] : null,
    ...(format ? { numberExclusiveOptions: { format } } : {}),
    ...extra
  } as IElement['control']
})

// 版面：0 补偿零宽元素、1 文本 x、2 前缀、3 起为值（或占位符）
const VALUE_START = 3

describe('数值控件格式', () => {
  let ctx: TestEditorContext
  afterEach(() => ctx?.destroy())

  const create = (main: IElement[]) => {
    ctx = createTestEditor({
      data: { header: [], main: [{ value: 'x' }, ...main], footer: [] }
    })
    return ctx
  }
  const getControl = (id: string) =>
    ctx.editor.command.getControlValue({ id })![0]
  const focus = (startIndex: number, endIndex = startIndex) => {
    ctx.editor.command.executeSetRange(startIndex, endIndex)
    ctx.editor.command.executeFocus({ range: { startIndex, endIndex } })
  }
  const type = (data: string) => {
    const textarea = ctx.container.querySelector('textarea')!
    for (const char of data) {
      textarea.dispatchEvent(
        new InputEvent('input', {
          data: char,
          inputType: 'insertText',
          bubbles: true
        })
      )
    }
  }
  const press = (key: string) => {
    ctx.container
      .querySelector('textarea')!
      .dispatchEvent(new KeyboardEvent('keydown', { key }))
  }

  it('未配置格式：行为不变', () => {
    create([numberControl('c1', '1234.5')])
    expect(getControl('c1').value).toBe('1234.5')
    expect(getControl('c1').innerText).toBe('1234.5')
  })

  it('初始值按格式显示，value 为标准数值', () => {
    create([numberControl('c1', '12345.6', EN)])
    expect(getControl('c1').innerText).toBe('12,345.60')
    expect(getControl('c1').value).toBe('12345.6')
  })

  it('德式千分位与小数符号', () => {
    create([numberControl('c1', '1234.5', DE)])
    expect(getControl('c1').innerText).toBe('1.234,5')
    expect(getControl('c1').value).toBe('1234.5')
  })

  it('API 赋值：标准数值优先，也接受格式文本', () => {
    create([numberControl('c1', null, EN), numberControl('c2', null, DE)])
    ctx.editor.command.executeSetControlValue({ id: 'c1', value: '9876.5' })
    expect(getControl('c1').innerText).toBe('9,876.50')
    ctx.editor.command.executeSetControlValue({ id: 'c1', value: '1,234.5' })
    expect(getControl('c1').innerText).toBe('1,234.50')
    expect(getControl('c1').value).toBe('1234.5')
    // 小数点为 . 的标准数值不会被当作德式千分位
    ctx.editor.command.executeSetControlValue({ id: 'c2', value: '0.123' })
    expect(getControl('c2').innerText).toBe('0,123')
    expect(getControl('c2').value).toBe('0.123')
  })

  it('输入：自动千分位、小数位补 0、光标位置正确', () => {
    create([numberControl('c1', null, EN)])
    focus(VALUE_START)
    type('1234')
    expect(getControl('c1').innerText).toBe('1,234.00')
    // 1 , 2 3 4 . 0 0：光标在 4 与小数点之间
    expect(ctx.editor.command.getRange().startIndex).toEqual(7)
    // 已有小数点：光标移动到小数点后
    type('.')
    expect(ctx.editor.command.getRange().startIndex).toEqual(8)
    expect(getControl('c1').innerText).toBe('1,234.00')
    type('5')
    expect(getControl('c1').innerText).toBe('1,234.50')
    expect(ctx.editor.command.getRange().startIndex).toEqual(9)
    // 小数位已满：覆盖对应位
    type('0')
    expect(getControl('c1').innerText).toBe('1,234.50')
    expect(ctx.editor.command.getRange().startIndex).toEqual(10)
  })

  it('输入千分位分隔符被忽略；小数位已满时末尾继续输入无效', () => {
    create([numberControl('c1', '1234.5', EN)])
    focus(VALUE_START + 7)
    type(',7')
    expect(getControl('c1').innerText).toBe('1,234.50')
    expect(ctx.editor.command.getRange().startIndex).toEqual(10)
    // 字母等非法字符同样无效
    type('a')
    expect(getControl('c1').innerText).toBe('1,234.50')
  })

  it('德式格式下输入的小数符号为逗号，点号视为千分位被忽略', () => {
    create([
      numberControl('c1', null, {
        thousandsSeparator: '.',
        decimalSeparator: ','
      })
    ])
    focus(VALUE_START)
    type('1234,5.')
    expect(getControl('c1').innerText).toBe('1.234,5')
    expect(getControl('c1').value).toBe('1234.5')
  })

  it('退格：删除后补 0，光标停在补 0 之前', () => {
    create([numberControl('c1', '12.57', EN)])
    focus(VALUE_START + 4)
    press('Backspace')
    expect(getControl('c1').innerText).toBe('12.50')
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START + 3)
    type('8')
    expect(getControl('c1').innerText).toBe('12.58')
  })

  it('千分位分隔符不可删除：退格越过它删前一位数字', () => {
    create([numberControl('c1', '1234.5', EN)])
    // 1 , 2 3 4 . 5 0：光标在逗号后，退格删的是 1，删后光标在值首（即前缀之后）
    focus(VALUE_START + 1)
    press('Backspace')
    expect(getControl('c1').innerText).toBe('234.50')
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START - 1)
  })

  it('千分位分隔符不可删除：向前删除越过它删后一位数字', () => {
    create([numberControl('c1', '1234.5', EN)])
    // 光标在逗号前，向前删除删的是 2
    focus(VALUE_START)
    press('Delete')
    expect(getControl('c1').innerText).toBe('134.50')
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START)
  })

  it('固定小数位：退格越过补 0 的位和小数点，删相邻数字', () => {
    create([numberControl('c1', '12345', EN)])
    // 1 2 , 3 4 5 . 0 0：光标在两个 0 之间，退格删的是 5
    focus(VALUE_START + 8)
    press('Backspace')
    expect(getControl('c1').innerText).toBe('1,234.00')
    // 光标停在 4 与小数点之间
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START + 4)
    // 光标在末尾同理
    focus(VALUE_START + 7)
    press('Backspace')
    expect(getControl('c1').innerText).toBe('123.00')
  })

  it('固定小数位：连续退格逐位删除，删到只剩 0 时清空', () => {
    create([numberControl('c1', '12.57', EN)])
    focus(VALUE_START + 4)
    press('Backspace')
    expect(getControl('c1').innerText).toBe('12.50')
    press('Backspace')
    expect(getControl('c1').innerText).toBe('12.00')
    press('Backspace')
    expect(getControl('c1').innerText).toBe('1.00')
    press('Backspace')
    expect(getControl('c1').value).toBeNull()
  })

  it('固定小数位：向前删除越过小数点，删后一位数字', () => {
    create([numberControl('c1', '12.57', EN)])
    // 光标在 2 与小数点之间，向前删除删的是 5
    focus(VALUE_START + 1)
    press('Delete')
    expect(getControl('c1').innerText).toBe('12.70')
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START + 2)
  })

  it('固定小数位：向前删除之后只有补 0 的位则不动', () => {
    create([numberControl('c1', '12', EN)])
    // 光标在小数点后
    focus(VALUE_START + 2)
    press('Delete')
    expect(getControl('c1').innerText).toBe('12.00')
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START + 2)
  })

  it('固定小数位：仅输入小数符号时可退格删除', () => {
    create([numberControl('c1', null, EN)])
    focus(VALUE_START)
    type('.')
    press('Backspace')
    expect(getControl('c1').value).toBeNull()
  })

  it('固定小数位：删到只剩前导 0 时清空', () => {
    create([numberControl('c1', null, EN)])
    focus(VALUE_START)
    type('0')
    expect(getControl('c1').innerText).toBe('0.00')
    press('Backspace')
    expect(getControl('c1').value).toBeNull()
  })

  it('不固定小数位：小数符号可删', () => {
    create([numberControl('c1', '12.5', { thousandsSeparator: ',' })])
    focus(VALUE_START + 3)
    press('Backspace')
    expect(getControl('c1').innerText).toBe('12.')
    // 光标在小数点前，向前删除小数点
    focus(VALUE_START + 1)
    press('Delete')
    expect(getControl('c1').innerText).toBe('12')
  })

  it('删除选区后按格式重排', () => {
    create([numberControl('c1', '12.57', EN)])
    // 选中 57（选区起点为小数点）
    focus(VALUE_START + 2, VALUE_START + 4)
    press('Backspace')
    expect(getControl('c1').innerText).toBe('12.00')
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START + 2)
    // 全选值后输入
    focus(VALUE_START - 1, VALUE_START + 4)
    type('7')
    expect(getControl('c1').innerText).toBe('7.00')
    expect(ctx.editor.command.getRange().startIndex).toEqual(VALUE_START)
  })

  it('删空后恢复占位符', () => {
    create([numberControl('c1', '7', EN)])
    focus(VALUE_START - 1, VALUE_START + 3)
    press('Backspace')
    expect(getControl('c1').value).toBeNull()
    type('5')
    expect(getControl('c1').innerText).toBe('5.00')
  })

  it('校验按标准数值进行，补 0 不计入小数位数', () => {
    create([
      numberControl('c1', '1200', EN, { validation: { max: 1000 } }),
      numberControl('c2', '5', EN, { validation: { precision: 1 } })
    ])
    const result = ctx.editor.command.executeValidate()
    expect(result.map(item => item.controlId)).toEqual(['c1'])
    expect(result[0].errors[0]).toContain('1000')
  })

  it('计算字段按标准数值参与运算，结果按格式显示', () => {
    create([
      numberControl('cA', '1234.5', EN),
      numberControl('cB', null, EN, { compute: "getValue('cA') + 1" })
    ])
    expect(getControl('cB').innerText).toBe('1,235.50')
    expect(getControl('cB').value).toBe('1235.5')
  })

  it.each([{ prefix: '[[' }, { preText: '￥' }])(
    '切换分隔符时保留带前缀或前文本的数值 %o',
    extra => {
      create([numberControl('c1', '1234', { thousandsSeparator: ',' }, extra)])
      ctx.editor.command.executeSetControlProperties({
        id: 'c1',
        properties: { numberExclusiveOptions: { format: DE } }
      })
      expect(getControl('c1')).toMatchObject({
        value: '1234',
        innerText: '1.234'
      })
    }
  )

  it('切换分隔符时仅格式化当前数值，保留删除留痕', () => {
    ctx = createTestEditor({
      data: [numberControl('c1', '1234', { thousandsSeparator: ',' })],
      options: { trace: { disabled: false } }
    })
    const { command } = ctx.editor
    command.executeSetControlValue({ id: 'c1', value: '1934' })
    const elements = () => command.getValue().data.main[0].control!.value!
    const previous = elements().filter(isElementTraceDeleted)
    expect(previous.map(el => el.value)).toEqual(['2'])
    command.executeSetControlProperties({
      id: 'c1',
      properties: { numberExclusiveOptions: { format: DE } }
    })
    expect(getControl('c1')).toMatchObject({
      value: '1934',
      innerText: '1.934'
    })
    expect(elements().map(el => el.value).join('')).toBe('1.9234')
    expect(elements().filter(isElementTraceDeleted)).toEqual(previous)
  })

  it('变更格式：已有值按新格式重排；解除格式还原为标准数值', () => {
    create([numberControl('c1', '1234.5', EN, { conceptId: 'n1' })])
    ctx.editor.command.executeSetControlProperties({
      conceptId: 'n1',
      properties: {
        numberExclusiveOptions: {
          format: { thousandsSeparator: '.', decimalSeparator: ',' }
        }
      }
    })
    const changed = getControl('c1')
    expect(changed.innerText).toBe('1.234,5')
    expect(changed.value).toBe('1234.5')
    ctx.editor.command.executeSetControlProperties({
      conceptId: 'n1',
      properties: { numberExclusiveOptions: {} }
    })
    expect(getControl('c1').innerText).toBe('1234.5')
  })
})
