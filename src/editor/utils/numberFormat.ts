import { ElementType } from '../dataset/enum/Element'
import type { IControl } from '../interface/Control'
import type { IElement } from '../interface/Element'

// 归一化后的数值控件格式：千分位分隔符为空串即不加千分位，decimalPlaces 为 null 即不固定小数位
export interface INumberFormat {
  thousandsSeparator: string
  decimalSeparator: string
  decimalPlaces: number | null
}

// 未配置格式的数值控件：标准数值文本
export const PLAIN_NUMBER_FORMAT: Readonly<INumberFormat> = {
  thousandsSeparator: '',
  decimalSeparator: '.',
  decimalPlaces: null
}

// 标准数值文本（含编辑中间态）：可选符号 + 整数/小数部分，小数点为 .
const NUMBER_TEXT_REG = /^([+-]?)(\d*)(?:\.(\d*))?$/

export function getNumberFormat(control?: IControl): INumberFormat | null {
  const format = control?.numberExclusiveOptions?.format
  if (!format) return null
  const decimalSeparator = format.decimalSeparator || '.'
  return {
    // 千分位分隔符与小数符号相同时不启用千分位
    thousandsSeparator:
      format.thousandsSeparator &&
      format.thousandsSeparator !== decimalSeparator
        ? format.thousandsSeparator
        : '',
    decimalSeparator,
    // 非法小数位数视为不固定
    decimalPlaces:
      typeof format.decimalPlaces === 'number' &&
      Number.isInteger(format.decimalPlaces) &&
      format.decimalPlaces >= 0
        ? format.decimalPlaces
        : null
  }
}

// 标准数值文本归一化：去整数部分前导 0、小数部分末尾 0
function normalizeCanonicalText(text: string): string {
  const [, sign, integer = '', decimal = ''] = NUMBER_TEXT_REG.exec(text)!
  const integerText = integer.replace(/^0+(?=\d)/, '') || '0'
  const decimalText = decimal.replace(/0+$/, '')
  const body = decimalText ? `${integerText}.${decimalText}` : integerText
  return body === '0' ? body : `${sign}${body}`
}

function parseCanonicalText(text: string): string | null {
  return NUMBER_TEXT_REG.test(text) && /\d/.test(text)
    ? normalizeCanonicalText(text)
    : null
}

// 按格式解析：文本须符合「符号 整数(千分位分组) 小数符号 小数」结构
function parseFormatText(text: string, format: INumberFormat): string | null {
  const { thousandsSeparator, decimalSeparator } = format
  if (!/\d/.test(text)) return null
  const decimalIndex = text.indexOf(decimalSeparator)
  const integerText = ~decimalIndex ? text.slice(0, decimalIndex) : text
  const decimalText = ~decimalIndex ? text.slice(decimalIndex + 1) : ''
  // 除首组（1~3 位）外每组恰 3 位
  const groupList = thousandsSeparator
    ? integerText.split(thousandsSeparator)
    : [integerText]
  const isGroupValid =
    groupList.length === 1
      ? /^[+-]?\d*$/.test(groupList[0])
      : /^[+-]?\d{1,3}$/.test(groupList[0]) &&
        groupList.slice(1).every(group => /^\d{3}$/.test(group))
  if (!isGroupValid || !/^\d*$/.test(decimalText)) return null
  return normalizeCanonicalText(
    text.replaceAll(thousandsSeparator, '').replace(decimalSeparator, '.')
  )
}

// 控件内的显示文本 → 标准数值文本：优先按格式，不符合格式时按标准数值
export function getNumberValueText(
  text: string,
  format: INumberFormat
): string | null {
  return parseFormatText(text, format) ?? parseCanonicalText(text)
}

// 赋值文本 → 标准数值文本：优先按标准数值，其次按格式
export function parseNumberText(
  text: string,
  format: INumberFormat
): string | null {
  return parseCanonicalText(text) ?? parseFormatText(text, format)
}

// 显示文本 → 标准文本；offsets 下标为显示文本偏移量，值为标准文本偏移量。
// 文本不符合格式（如存量的科学计数法）返回 null
export function getNumberEditText(
  text: string,
  format: INumberFormat
): { editText: string; offsets: number[] } | null {
  let editText = ''
  const offsets: number[] = []
  for (const char of text) {
    offsets.push(editText.length)
    if (char === format.thousandsSeparator) continue
    editText += char === format.decimalSeparator ? '.' : char
  }
  offsets.push(editText.length)
  return NUMBER_TEXT_REG.test(editText) ? { editText, offsets } : null
}

// 标准文本偏移量 → 显示文本偏移量（落在千分位分隔符之前、补 0 之前），超出时取显示文本末尾
export function getNumberDisplayOffset(
  text: string,
  offset: number,
  format: INumberFormat
): number {
  const editInfo = getNumberEditText(text, format)
  const index = editInfo ? editInfo.offsets.indexOf(offset) : -1
  return ~index ? index : text.length
}

// 数字字符串加一，进位可能使位数增加
function roundUpDigits(digits: string): string {
  const list = digits.split('')
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i] === '9') {
      list[i] = '0'
      continue
    }
    list[i] = String(Number(list[i]) + 1)
    return list.join('')
  }
  return `1${list.join('')}`
}

// 标准文本（含编辑中间态）→ 显示文本
export function formatNumberText(
  text: string,
  format: INumberFormat
): string | null {
  const match = NUMBER_TEXT_REG.exec(text)
  if (!match) return null
  const { thousandsSeparator, decimalSeparator, decimalPlaces } = format
  let sign = match[1]
  let integer = match[2]
  let decimal = match[3] ?? ''
  let hasDecimal = match[3] !== undefined
  if (decimalPlaces !== null && (integer || decimal)) {
    if (decimal.length > decimalPlaces) {
      // 超出小数位：按十进制四舍五入，避免二进制浮点误差
      const digits = `${integer}${decimal}`
      const keep = digits.length - decimal.length + decimalPlaces
      const kept = digits.slice(0, keep)
      const rounded = digits[keep] >= '5' ? roundUpDigits(kept) : kept
      integer =
        rounded.length > decimalPlaces
          ? rounded.slice(0, rounded.length - decimalPlaces)
          : '0'
      decimal =
        rounded.length > decimalPlaces
          ? rounded.slice(rounded.length - decimalPlaces)
          : rounded
      // 舍入到 0 时不再保留符号
      if (integer === '0' && !Number(decimal)) sign = ''
    } else {
      decimal = decimal.padEnd(decimalPlaces, '0')
    }
    hasDecimal = decimalPlaces > 0
  }
  // 整数部分每 3 位插入千分位
  const integerText = integer.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    () => thousandsSeparator
  )
  return `${sign}${integerText}${hasDecimal ? `${decimalSeparator}${decimal}` : ''}`
}

export interface INumberEditResult {
  // 编辑后的标准文本
  text: string
  // 光标在标准文本中的偏移量
  offset: number
}

// 向数值输入字符（已转为标准形式：小数点为 .），返回 null 表示输入无效。
// 固定小数位且小数位已满时：光标在小数部分内则覆盖对应位，在末尾则无效
export function editNumberText(
  text: string,
  range: { startIndex: number; endIndex: number },
  input: string,
  format: INumberFormat
): INumberEditResult | null {
  const { startIndex, endIndex } = range
  const { decimalPlaces } = format
  const dotIndex = text.indexOf('.')
  let deleteEnd = endIndex
  if (startIndex === endIndex) {
    // 不保留小数时小数符号无效
    if (input === '.' && decimalPlaces === 0) return null
    // 已有小数点：光标移动到小数点后
    if (input === '.' && ~dotIndex) return { text, offset: dotIndex + 1 }
    if (
      /^\d$/.test(input) &&
      decimalPlaces !== null &&
      ~dotIndex &&
      dotIndex < startIndex &&
      text.length - dotIndex > decimalPlaces
    ) {
      if (startIndex === text.length) return null
      deleteEnd = startIndex + 1
    }
  }
  const nextText = `${text.slice(0, startIndex)}${input}${text.slice(deleteEnd)}`
  return NUMBER_TEXT_REG.test(nextText)
    ? { text: nextText, offset: startIndex + input.length }
    : null
}

// 控件值按格式重排（就地替换 valueList），sourceFormat 为原文本所用格式，缺省同目标格式。
// 文本不符合格式时不处理，返回是否有变更
export function formatNumberValueElementList(
  valueList: IElement[],
  format: INumberFormat | null,
  sourceFormat: INumberFormat = format!
): boolean {
  // 仅处理单字符文本元素
  if (
    !format ||
    valueList.some(
      element =>
        element.value.length !== 1 ||
        (element.type && element.type !== ElementType.TEXT)
    )
  ) {
    return false
  }
  const text = valueList.map(element => element.value).join('')
  const valueText = getNumberValueText(text, sourceFormat)
  const nextText =
    valueText === null ? null : formatNumberText(valueText, format)
  if (!nextText || nextText === text) return false
  // 各字符沿用原值同位字符的样式，新增字符（千分位分隔符、补位的 0）沿用相邻字符样式
  const sourceList = valueList.filter(
    element => element.value !== sourceFormat.thousandsSeparator
  )
  const getElement = (index: number) =>
    sourceList[index] || sourceList[sourceList.length - 1]
  let sourceIndex = 0
  const nextList = Array.from(nextText, char =>
    char === format.thousandsSeparator
      ? { ...getElement(sourceIndex - 1), value: char }
      : { ...getElement(sourceIndex++), value: char }
  )
  valueList.splice(0, valueList.length, ...nextList)
  return true
}
