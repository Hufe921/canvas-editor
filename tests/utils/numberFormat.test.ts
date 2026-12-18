import { describe, it, expect } from 'vitest'
import {
  editNumberText,
  formatNumberText,
  formatNumberValueElementList,
  getNumberDisplayOffset,
  getNumberEditText,
  getNumberFormat,
  getNumberValueText,
  parseNumberText
} from '../../src/editor/utils/numberFormat'
import type { INumberFormat } from '../../src/editor/utils/numberFormat'
import type { IControlNumberFormat } from '../../src/editor/interface/Control'
import type { IElement } from '../../src/editor/interface/Element'

const EN: INumberFormat = {
  thousandsSeparator: ',',
  decimalSeparator: '.',
  decimalPlaces: 2
}
const DE: INumberFormat = {
  thousandsSeparator: '.',
  decimalSeparator: ',',
  decimalPlaces: 2
}

const get = (format?: IControlNumberFormat) =>
  getNumberFormat({ numberExclusiveOptions: { format } } as never)!

const format = (text: string, f: INumberFormat) => formatNumberText(text, f)!

describe('getNumberFormat', () => {
  it('未配置返回 null', () => {
    expect(getNumberFormat(undefined)).toBeNull()
    expect(get()).toBeNull()
  })

  it('缺省：不加千分位、小数符号为 .、不固定小数位', () => {
    expect(get({})).toEqual({
      thousandsSeparator: '',
      decimalSeparator: '.',
      decimalPlaces: null
    })
  })

  it('千分位与小数符号相同时不启用千分位；非法小数位数视为不固定', () => {
    expect(
      get({ thousandsSeparator: '.', decimalSeparator: '.' }).thousandsSeparator
    ).toBe('')
    expect(get({ decimalPlaces: -1 }).decimalPlaces).toBeNull()
    expect(get({ decimalPlaces: 1.5 }).decimalPlaces).toBeNull()
  })
})

describe('parseNumberText / getNumberValueText', () => {
  it('赋值优先按标准数值', () => {
    expect(parseNumberText('1234.5', DE)).toBe('1234.5')
    expect(parseNumberText('0.123', DE)).toBe('0.123')
    expect(parseNumberText('1.234,5', DE)).toBe('1234.5')
    expect(parseNumberText('1,234.50', EN)).toBe('1234.5')
  })

  it('控件显示文本优先按格式', () => {
    expect(getNumberValueText('1.234', DE)).toBe('1234')
    expect(getNumberValueText('1.234,5', DE)).toBe('1234.5')
    expect(getNumberValueText('12,345.60', EN)).toBe('12345.6')
    expect(getNumberValueText('123.456.789', DE)).toBe('123456789')
  })

  it('千分位须为 3 位分组，否则按标准数值（兼容存量数值）', () => {
    expect(getNumberValueText('1234.5', DE)).toBe('1234.5')
    expect(getNumberValueText('12.34', DE)).toBe('12.34')
    expect(getNumberValueText('1,23', EN)).toBeNull()
    expect(getNumberValueText('12,34.5', EN)).toBeNull()
  })

  it('非法文本返回 null', () => {
    for (const text of ['abc', '', '-', '.', '1.2.3', '1e5', '12 3']) {
      expect(parseNumberText(text, EN)).toBeNull()
    }
  })

  it('归一化：去前导 0、末尾 0，0 不保留符号', () => {
    expect(getNumberValueText('007.00', EN)).toBe('7')
    expect(getNumberValueText('1,200.00', EN)).toBe('1200')
    expect(getNumberValueText('-0.00', EN)).toBe('0')
    expect(getNumberValueText('-1,234.50', EN)).toBe('-1234.5')
  })
})

describe('formatNumberText', () => {
  it('千分位与固定小数位', () => {
    expect(format('1234.5', EN)).toBe('1,234.50')
    expect(format('123456789', EN)).toBe('123,456,789.00')
    expect(format('5', EN)).toBe('5.00')
    expect(format('-1234.5', EN)).toBe('-1,234.50')
    expect(format('1234.5', DE)).toBe('1.234,50')
  })

  it('不固定小数位时保留原样，仅加千分位', () => {
    const f = { ...EN, decimalPlaces: null }
    expect(format('1234.5', f)).toBe('1,234.5')
    expect(format('1234', f)).toBe('1,234')
    expect(format('1234.', f)).toBe('1,234.')
    expect(format('-', f)).toBe('-')
    expect(format('', f)).toBe('')
  })

  it('小数位数为 0：只保留整数', () => {
    const f = { ...EN, decimalPlaces: 0 }
    expect(format('1234.5', f)).toBe('1,235')
    expect(format('1234', f)).toBe('1,234')
  })

  it('超出小数位按十进制四舍五入（不受浮点误差影响）', () => {
    expect(format('1.005', EN)).toBe('1.01')
    expect(format('9.99', { ...EN, decimalPlaces: 1 })).toBe('10.0')
    expect(format('99.5', { ...EN, decimalPlaces: 0 })).toBe('100')
    expect(format('-1.005', EN)).toBe('-1.01')
    expect(format('.006', EN)).toBe('0.01')
    expect(format('-0.004', EN)).toBe('0.00')
  })

  it('非法文本返回 null', () => {
    expect(formatNumberText('abc', EN)).toBeNull()
    expect(formatNumberText('1.2.3', EN)).toBeNull()
  })
})

describe('显示文本与标准文本的偏移映射', () => {
  it('显示文本偏移量 → 标准文本偏移量', () => {
    expect(getNumberEditText('1,234.50', EN)).toEqual({
      editText: '1234.50',
      offsets: [0, 1, 1, 2, 3, 4, 5, 6, 7]
    })
  })

  it('不符合格式的文本返回 null', () => {
    expect(getNumberEditText('1e5', EN)).toBeNull()
  })

  it('标准文本偏移量 → 显示文本偏移量：落在千分位分隔符之前、补 0 之前', () => {
    expect(getNumberDisplayOffset('1,234.00', 1, EN)).toBe(1)
    expect(getNumberDisplayOffset('1,234.00', 4, EN)).toBe(5)
    expect(getNumberDisplayOffset('12.50', 2, EN)).toBe(2)
    // 超出时取显示文本末尾
    expect(getNumberDisplayOffset('12.50', 6, EN)).toBe(5)
  })
})

describe('editNumberText', () => {
  const edit = (
    text: string,
    offset: number,
    input: string,
    f: INumberFormat = EN
  ) => editNumberText(text, { startIndex: offset, endIndex: offset }, input, f)

  it('插入', () => {
    expect(edit('123', 3, '4')).toEqual({ text: '1234', offset: 4 })
    expect(edit('123', 0, '4')).toEqual({ text: '4123', offset: 1 })
    expect(edit('12', 2, '.')).toEqual({ text: '12.', offset: 3 })
  })

  it('已有小数点时输入小数点：光标移动到小数点后', () => {
    expect(edit('12.5', 1, '.')).toEqual({ text: '12.5', offset: 3 })
  })

  it('不保留小数时小数点无效', () => {
    expect(edit('12', 2, '.', { ...EN, decimalPlaces: 0 })).toBeNull()
  })

  it('小数位已满：光标在小数部分内覆盖对应位', () => {
    expect(edit('12.00', 3, '5')).toEqual({ text: '12.50', offset: 4 })
    expect(edit('12.50', 4, '7')).toEqual({ text: '12.57', offset: 5 })
  })

  it('小数位已满：末尾继续输入无效', () => {
    expect(edit('12.57', 5, '8')).toBeNull()
  })

  it('不固定小数位时小数部分照常插入', () => {
    expect(edit('12.5', 4, '7', { ...EN, decimalPlaces: null })).toEqual({
      text: '12.57',
      offset: 5
    })
  })

  it('替换选区', () => {
    expect(
      editNumberText('1234.50', { startIndex: 0, endIndex: 7 }, '7', EN)
    ).toEqual({ text: '7', offset: 1 })
  })

  it('结果非法返回 null', () => {
    expect(
      editNumberText('12.5', { startIndex: 0, endIndex: 1 }, '.', EN)
    ).toBeNull()
  })
})

describe('formatNumberValueElementList', () => {
  const elements = (text: string): IElement[] =>
    Array.from(text, value => ({ value }))

  it('初始值按格式重排，字符沿用原样式', () => {
    const valueList = [
      { value: '1', bold: true },
      { value: '2' },
      { value: '3' },
      { value: '4' }
    ]
    expect(formatNumberValueElementList(valueList, EN)).toBe(true)
    expect(valueList.map(element => element.value).join('')).toBe('1,234.00')
    // 千分位分隔符沿用前一位样式，补位的 0 沿用末位样式
    expect(valueList[1]).toMatchObject({ value: ',', bold: true })
    expect(
      valueList.slice(2).every(element => element.bold === undefined)
    ).toBe(true)
  })

  it('格式变更：原文本按旧格式解析，按新格式重排', () => {
    const valueList = elements('1,234.50')
    expect(formatNumberValueElementList(valueList, DE, EN)).toBe(true)
    expect(valueList.map(element => element.value).join('')).toBe('1.234,50')
  })

  it('未配置格式、文本已符合格式或非法时不处理', () => {
    expect(formatNumberValueElementList(elements('1,234'), null)).toBe(false)
    expect(formatNumberValueElementList(elements('1,234.00'), EN)).toBe(false)
    expect(formatNumberValueElementList(elements('abc'), EN)).toBe(false)
  })

  it('非单字符文本元素时不处理', () => {
    expect(formatNumberValueElementList([{ value: '12' }], EN)).toBe(false)
  })
})
