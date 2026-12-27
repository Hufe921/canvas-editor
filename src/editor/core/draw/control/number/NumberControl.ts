import { NON_NUMBER_STR_REG } from '../../../../dataset/constant/Regular'
import { ControlComponent } from '../../../../dataset/enum/Control'
import { ElementType } from '../../../../dataset/enum/Element'
import { KeyMap } from '../../../../dataset/enum/KeyMap'
import {
  IControlContext,
  IControlRuleOption
} from '../../../../interface/Control'
import { IElement } from '../../../../interface/Element'
import { deepClone, omitObject, pickObject, splitText } from '../../../../utils'
import {
  getElementListText,
  isElementTraceDeleted,
  isTextElement
} from '../../../../utils/element'
import {
  editNumberText,
  formatNumberText,
  getNumberDisplayOffset,
  getNumberEditText,
  getNumberFormat,
  getNumberValueText,
  INumberEditResult,
  INumberFormat
} from '../../../../utils/numberFormat'
import { TextControl } from '../text/TextControl'
import { Calculator } from './Calculator'
import {
  CONTROL_STYLE_ATTR,
  EDITOR_ELEMENT_STYLE_ATTR
} from '../../../../dataset/constant/Element'

// 格式化模式下的当前值信息
interface IFormatValue {
  // 值（或占位符）前一个元素：前缀或前文本的末位
  anchorIndex: number
  // 可见值元素在元素列表中的索引，顺序即显示文本字符顺序（跳过留痕删除）
  valueIndexList: number[]
  // 显示文本
  text: string
  // 标准文本
  editText: string
  // 显示文本偏移量 → 标准文本偏移量
  offsets: number[]
}

export class NumberControl extends TextControl {
  private isPopup: boolean
  private calculator: Calculator | null

  constructor(element: IElement, control: any) {
    super(element, control)
    this.isPopup = false
    this.calculator = null
  }

  public getIsPopup(): boolean {
    return this.isPopup
  }

  public setValue(
    data: IElement[],
    context: IControlContext = {},
    options: IControlRuleOption = {}
  ): number {
    const format = this._getFormat()
    if (format) {
      const index = this._setFormatValue(data, context, options, format)
      // null：存量文本不符合格式，按原逻辑处理
      if (index !== null) return index
    }
    // 禁止存在非文本元素
    if (
      data.some(el => !isTextElement(el) || NON_NUMBER_STR_REG.test(el.value))
    ) {
      return -1
    }
    // 校验填充数据后是否是数值（任何数字都是可接受的值，只要它是有效的浮点数（即不是 NaN 或 Infinity））
    const elementList = context.elementList || this.control.getElementList()
    const range = context.range || this.control.getRange()
    this.control.shrinkBoundary(context)
    // 找到控件已经存在的元素并插入新元素后验证数值合法性
    const controlElementList = deepClone(data)
    const { startIndex, endIndex } = range
    const startElement = elementList[startIndex]
    if (
      this.control.getIsExistValueByElementListIndex(elementList, startIndex)
    ) {
      // 向左查找
      let preIndex = startIndex
      while (preIndex > 0) {
        const preElement = elementList[preIndex]
        if (
          preElement.controlId !== startElement.controlId ||
          preElement.controlComponent === ControlComponent.PREFIX ||
          preElement.controlComponent === ControlComponent.PRE_TEXT
        ) {
          break
        }
        controlElementList.unshift(preElement)
        preIndex--
      }
      // 向右查找
      let nextIndex = endIndex + 1
      while (nextIndex < elementList.length) {
        const nextElement = elementList[nextIndex]
        if (
          nextElement.controlId !== startElement.controlId ||
          nextElement.controlComponent === ControlComponent.POSTFIX ||
          nextElement.controlComponent === ControlComponent.POST_TEXT
        ) {
          break
        }
        controlElementList.push(nextElement)
        nextIndex++
      }
    }
    // 提取文本
    const text = getElementListText(controlElementList)
    if (Number.isNaN(Number(text)) || !Number.isFinite(Number(text))) {
      return -1
    }
    return super.setValue(data, context, options)
  }

  private _getFormat(): INumberFormat | null {
    return getNumberFormat(this.element.control)
  }

  // 收集格式化模式下的当前值信息；存量文本不符合格式时返回 null
  private _getFormatValue(
    format: INumberFormat,
    context: IControlContext = {}
  ): IFormatValue | null {
    const elementList = context.elementList || this.control.getElementList()
    const range = context.range || this.control.getRange()
    const startElement = elementList[range.startIndex]
    const controlId = startElement?.controlId || this.element.controlId
    if (!controlId) return null
    const isValueComponent = (element: IElement) =>
      element.controlId === controlId &&
      (element.controlComponent === ControlComponent.VALUE ||
        element.controlComponent === ControlComponent.PLACEHOLDER)
    // 向左定位值（或占位符）前一个元素
    let anchorIndex = range.startIndex
    while (anchorIndex > 0 && isValueComponent(elementList[anchorIndex])) {
      anchorIndex--
    }
    // 向右收集可见值元素
    const valueIndexList: number[] = []
    const valueList: IElement[] = []
    for (let index = anchorIndex + 1; index < elementList.length; index++) {
      const element = elementList[index]
      if (!isValueComponent(element)) break
      if (
        element.controlComponent === ControlComponent.VALUE &&
        !isElementTraceDeleted(element)
      ) {
        valueIndexList.push(index)
        valueList.push(element)
      }
    }
    const text = getElementListText(valueList)
    const editInfo = getNumberEditText(text, format)
    return editInfo ? { anchorIndex, valueIndexList, text, ...editInfo } : null
  }

  // 元素索引 → 显示文本偏移量（值前一个元素即 0）
  private _getFormatOffset(value: IFormatValue, elementIndex: number): number {
    const position = value.valueIndexList.indexOf(elementIndex)
    return ~position ? position + 1 : 0
  }

  // 显示文本偏移量 → 元素索引（偏移量为 0 即值前一个元素）
  private _getFormatIndex(value: IFormatValue, offset: number): number {
    if (offset <= 0) return value.anchorIndex
    return value.valueIndexList[
      Math.min(offset, value.valueIndexList.length) - 1
    ]
  }

  // 编辑结果按格式写回：仅改动差异部分，返回光标元素索引；格式化失败返回 -1
  private _setFormatText(
    value: IFormatValue,
    result: INumberEditResult | null,
    context: IControlContext,
    options: IControlRuleOption
  ): number {
    const format = this._getFormat()
    const text = result && format ? formatNumberText(result.text, format) : null
    if (!format || !result || text === null) return -1
    const caretOffset = getNumberDisplayOffset(text, result.offset, format)
    if (value.text !== text) {
      // 差异区间：公共前缀、后缀之外
      let prefixLength = 0
      let suffixLength = 0
      while (
        prefixLength < value.text.length &&
        value.text[prefixLength] === text[prefixLength]
      ) {
        prefixLength++
      }
      const maxSuffixLength =
        Math.min(value.text.length, text.length) - prefixLength
      while (
        suffixLength < maxSuffixLength &&
        value.text[value.text.length - 1 - suffixLength] ===
          text[text.length - 1 - suffixLength]
      ) {
        suffixLength++
      }
      const startIndex = this._getFormatIndex(value, prefixLength)
      const endIndex = this._getFormatIndex(
        value,
        value.text.length - suffixLength
      )
      const data = splitText(
        text.slice(prefixLength, text.length - suffixLength)
      ).map(value => ({ value }))
      super.setValue(
        data,
        {
          elementList: context.elementList || this.control.getElementList(),
          range: { startIndex, endIndex }
        },
        options
      )
      // 值清空后补回占位符
      if (!text) {
        this.control.addPlaceholder(startIndex, context)
      }
    }
    // 值元素已变更，从锚点重新收集以定位光标（旧光标可能已落在变更后的值外）
    return this._getFormatIndex(
      this._getFormatValue(format, {
        elementList: context.elementList,
        range: { startIndex: value.anchorIndex, endIndex: value.anchorIndex }
      })!,
      caretOffset
    )
  }

  // 格式化模式赋值，返回 null 表示存量文本不符合格式
  private _setFormatValue(
    data: IElement[],
    context: IControlContext,
    options: IControlRuleOption,
    format: INumberFormat
  ): number | null {
    if (
      !options.isIgnoreDisabledRule &&
      this.control.getIsDisabledControl(context)
    ) {
      return -1
    }
    this.control.shrinkBoundary(context)
    const value = this._getFormatValue(format, context)
    if (!value) return null
    if (data.some(element => !isTextElement(element))) return -1
    // 输入转标准形式：千分位分隔符忽略，小数符号转为小数点
    const rawText = data.map(element => element.value).join('')
    const input = rawText
      .replaceAll(format.thousandsSeparator, '')
      .replaceAll(format.decimalSeparator, '.')
    // 仅输入千分位分隔符或含非法字符：忽略
    if (!/^[0-9+.-]+$/.test(input)) return -1
    const { startIndex, endIndex } = context.range || this.control.getRange()
    const range = {
      startIndex: value.offsets[this._getFormatOffset(value, startIndex)],
      endIndex: value.offsets[this._getFormatOffset(value, endIndex)]
    }
    // 整值替换时输入按数值文本解析（不符合格式的按标准数值），否则按字符编辑
    const isWhole =
      !value.editText ||
      (range.startIndex === 0 && range.endIndex === value.editText.length)
    const valueText = isWhole ? getNumberValueText(rawText, format) : null
    return this._setFormatText(
      value,
      valueText
        ? { text: valueText, offset: valueText.length }
        : editNumberText(value.editText, range, input, format),
      context,
      options
    )
  }

  // 格式化模式删除：isBackspace 为 null 表示剪切（仅处理选区）。
  // 返回 null 表示未处理（值首尾、无选区的剪切等），交给父类
  private _deleteFormatValue(
    isBackspace: boolean | null,
    format: INumberFormat
  ): number | null {
    if (this.control.getIsDisabledControl()) return null
    this.control.shrinkBoundary()
    const value = this._getFormatValue(format)
    if (!value) return null
    const { startIndex, endIndex } = this.control.getRange()
    const startOffset = this._getFormatOffset(value, startIndex)
    const endOffset = this._getFormatOffset(value, endIndex)
    // 删除区间在标准文本中的位置
    const editStart = value.offsets[startOffset]
    const editEnd = value.offsets[endOffset]
    if (startIndex !== endIndex) {
      // 删除选区后按格式重排
      return this._setFormatText(
        value,
        {
          text: `${value.editText.slice(0, editStart)}${value.editText.slice(editEnd)}`,
          offset: editStart
        },
        {},
        {}
      )
    }
    if (isBackspace === null) return null
    // 值首（尾）：交给父类处理（前后缀、占位符、删除控件）
    if (isBackspace ? !startOffset : startOffset === value.text.length) {
      return null
    }
    // 沿删除方向逐位前进，删除作用于相邻数字：千分位分隔符与固定小数位下的小数符号不可删除，
    // 固定小数位下删除补 0 的位后显示不变，以上均越过
    const isFixed = format.decimalPlaces !== null
    // 值内尚无数字时小数符号可删（如仅输入了小数符号）
    const isDecimalStructural = isFixed && /\d/.test(value.editText)
    let offset = startOffset
    while (isBackspace ? offset > 0 : offset < value.text.length) {
      const char = value.text[isBackspace ? offset - 1 : offset]
      const isStructural =
        char === format.thousandsSeparator ||
        (char === format.decimalSeparator && isDecimalStructural)
      if (!isStructural) {
        const editIndex = value.offsets[offset] - (isBackspace ? 1 : 0)
        let text = `${value.editText.slice(0, editIndex)}${value.editText.slice(editIndex + 1)}`
        // 固定小数位下删到只剩 0（如 .00）即清空
        if (isFixed && /^[+-]?\.?0*$/.test(text)) text = ''
        if (formatNumberText(text, format) !== value.text) {
          // 删到无数字（如仅剩小数符号）时光标置于末尾，便于继续退格清空
          return this._setFormatText(
            value,
            { text, offset: /\d/.test(text) ? editIndex : text.length },
            {},
            {}
          )
        }
      }
      offset += isBackspace ? -1 : 1
    }
    // 越过后无可删的数字（如固定小数位下小数部分全是补 0 的位）：不动
    return startIndex
  }

  public keydown(evt: KeyboardEvent): number | null {
    const format = this._getFormat()
    if (format && (evt.key === KeyMap.Backspace || evt.key === KeyMap.Delete)) {
      const index = this._deleteFormatValue(
        evt.key === KeyMap.Backspace,
        format
      )
      // null：交给父类处理
      if (index !== null) return index
    }
    return super.keydown(evt)
  }

  public cut(): number {
    const format = this._getFormat()
    if (format) {
      const index = this._deleteFormatValue(null, format)
      // null：交给父类处理
      if (index !== null) return index
    }
    return super.cut()
  }

  private _setCalculatedValue(value: number) {
    // 清空旧值
    const prefixIndex = super.clearValue(
      {},
      {
        isAddPlaceholder: false,
        isIgnoreDeletedRule: true
      }
    )
    if (!~prefixIndex) return

    // 样式赋值元素-默认值的第一个字符样式，否则取默认样式
    const elementList = this.control.getElementList()
    const range = this.control.getRange()
    const valueElement = this.getValue()[0]
    const styleElement = valueElement
      ? pickObject(valueElement, EDITOR_ELEMENT_STYLE_ATTR)
      : pickObject(elementList[range.startIndex], CONTROL_STYLE_ATTR)

    // 属性赋值元素-默认为前缀属性
    const propertyElement = omitObject(
      elementList[prefixIndex],
      EDITOR_ELEMENT_STYLE_ATTR
    )

    // 创建新的元素
    const format = this._getFormat()
    const valueStr =
      (format && formatNumberText(value.toString(), format)) || value.toString()
    const data: IElement[] = []

    for (let i = 0; i < valueStr.length; i++) {
      const newElement: IElement = {
        ...styleElement,
        ...propertyElement,
        type: ElementType.TEXT,
        value: valueStr[i],
        controlComponent: ControlComponent.VALUE
      }
      data.push(newElement)
    }

    // 设置值
    this.setValue(data, {
      range: { startIndex: prefixIndex, endIndex: prefixIndex }
    })

    // 重新渲染控件
    this.control.repaintControl({
      curIndex: prefixIndex + data.length
    })

    // 触发控件内容变化事件
    this.control.emitControlContentChange()

    // 销毁弹窗
    this.destroy()
  }

  public awake() {
    // 检查是否启用计算器模式
    const isCalculatorEnabled =
      this.element.control?.numberExclusiveOptions?.calculatorDisabled === false
    if (
      this.isPopup ||
      !isCalculatorEnabled ||
      this.control.getIsDisabledControl() ||
      !this.control.getIsRangeWithinControl()
    ) {
      return
    }
    const { startIndex } = this.control.getRange()
    const elementList = this.control.getElementList()
    if (elementList[startIndex + 1]?.controlId !== this.element.controlId) {
      return
    }

    // 创建计算器实例
    this.calculator = new Calculator({
      control: this.control,
      onCalculate: result => {
        this._setCalculatedValue(result)
      }
    })

    // 显示计算器弹窗
    this.calculator.createPopup()
    this.isPopup = true
  }

  public destroy() {
    if (!this.isPopup) return
    this.calculator?.destroy()
    this.calculator = null
    this.isPopup = false
  }
}
