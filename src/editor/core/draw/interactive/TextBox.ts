import { ZERO } from '../../../dataset/constant/Common'
import {
  defaultTextBoxAttr,
  TEXT_BOX_BORDER_SIZE,
  TEXT_BOX_MIN_SIZE
} from '../../../dataset/constant/TextBox'
import { EditorZone } from '../../../dataset/enum/Editor'
import { ElementType } from '../../../dataset/enum/Element'
import { DeepRequired, IPadding } from '../../../interface/Common'
import { IEditorOption } from '../../../interface/Editor'
import { IElement, IElementPosition } from '../../../interface/Element'
import {
  IGetTextBoxValueOption,
  IGetTextBoxValueResult,
  IInsertTextBoxOption,
  ILocationTextBoxOption,
  ISetTextBoxPropertiesOption,
  ISetTextBoxValueOption
} from '../../../interface/TextBox'
import { ICurrentPosition, IPositionContext } from '../../../interface/Position'
import { IRow } from '../../../interface/Row'
import { BidiCaretAffinity } from '../../../interface/Range'
import { getNearestBidiCaret } from '../../bidi/resolver/BidiCaret'
import { clamp, deepClone, getUUID } from '../../../utils'
import { formatElementList, zipElementList } from '../../../utils/element'
import type { IRenderContext } from '../../render/model/RenderContext'
import { Draw } from '../Draw'

export interface ITextBoxLayout {
  id: string
  element: IElement
  // 锚点在正文中的下标
  index: number
  pageNo: number
  valueList: IElement[]
  rowList: IRow[]
  positionList: IElementPosition[]
  // 以下均为缩放后的页内坐标
  x: number
  y: number
  width: number
  height: number
  padding: IPadding
  innerWidth: number
  // 行缓存来源：内嵌排版仅在宽度或内容变化时重算
  sourceValueList?: IElement[]
  sourceInnerWidth?: number
}

/** 管理文本框锚点、内嵌排版、渲染及编辑上下文 */
export class TextBox {
  private draw: Draw
  private options: DeepRequired<IEditorOption>

  private layoutMap: Map<IElement, ITextBoxLayout>
  // 当前计算得到的文本框列表（文档顺序）
  private layoutList: ITextBoxLayout[]

  constructor(draw: Draw) {
    this.draw = draw
    this.options = draw.getOptions()
    this.layoutMap = new Map()
    this.layoutList = []
  }

  // 正文断行时登记锚点，文档中不存在文本框时后续计算无需扫描
  public computeAnchor(element: IElement) {
    if (this.layoutMap.has(element)) return
    this.layoutMap.set(element, {
      id: element.id || getUUID(),
      element,
      index: 0,
      pageNo: 0,
      valueList: element.valueList || [],
      rowList: [],
      positionList: [],
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      padding: [0, 0, 0, 0],
      innerWidth: 0
    })
  }

  // 文本框锚点不参与行内排版，正文每次计算后刷新锚点下标、页码及内嵌位置；
  // 文本框内容编辑不参与增量排版，仅增量计算成功时内嵌行缓存必然仍有效
  public compute(isIncremental = false) {
    this.layoutList = []
    // 文档中不存在文本框时跳过扫描
    if (!this.layoutMap.size) return
    const visitedSet = new Set<IElement>()
    const pageRowList = this.draw.getPageRowList()
    for (let pageNo = 0; pageNo < pageRowList.length; pageNo++) {
      for (const row of pageRowList[pageNo]) {
        for (let j = 0; j < row.elementList.length; j++) {
          const element = row.elementList[j]
          if (element.type !== ElementType.TEXT_BOX) continue
          visitedSet.add(element)
          const layout = this.layoutMap.get(element)!
          layout.index = row.startIndex + j
          layout.pageNo = pageNo
          if (!isIncremental) {
            layout.rowList = []
          }
          this.refreshLayout(layout)
          this.layoutList.push(layout)
        }
      }
    }
    // 清理已删除锚点的缓存
    for (const element of this.layoutMap.keys()) {
      if (!visitedSet.has(element)) {
        this.layoutMap.delete(element)
      }
    }
  }

  // 依据元素属性重算几何信息、内嵌行及位置信息
  public refreshLayout(layout: ITextBoxLayout) {
    const { element } = layout
    const textBox = element.textBox || {}
    const { scale } = this.options
    const padding = textBox.padding || defaultTextBoxAttr.padding
    layout.padding = <IPadding>padding.map(v => v * scale)
    layout.width = (element.width || defaultTextBoxAttr.width) * scale
    layout.height = (element.height || defaultTextBoxAttr.height) * scale
    // 未指定坐标时默认使用锚点所在位置
    if (textBox.x === undefined || textBox.y === undefined) {
      const anchorPosition = this.draw.getPosition().getOriginalPositionList()[
        layout.index
      ]
      const [anchorX, anchorY] = anchorPosition?.coordinate.leftTop || [0, 0]
      layout.x = (textBox.x ?? anchorX / scale) * scale
      layout.y = (textBox.y ?? anchorY / scale) * scale
    } else {
      layout.x = textBox.x * scale
      layout.y = textBox.y * scale
    }
    layout.innerWidth = Math.max(
      layout.width - layout.padding[1] - layout.padding[3],
      0
    )
    // 内嵌排版不参与分页与分栏
    if (
      !layout.rowList.length ||
      layout.sourceValueList !== element.valueList ||
      layout.sourceInnerWidth !== layout.innerWidth
    ) {
      layout.valueList = element.valueList || []
      layout.rowList = this.draw.computeRowList({
        innerWidth: layout.innerWidth,
        elementList: layout.valueList,
        isFromTable: true
      })
      layout.sourceValueList = layout.valueList
      layout.sourceInnerWidth = layout.innerWidth
    }
    const positionList: IElementPosition[] = []
    this.draw.getPosition().computePageRowPosition({
      positionList,
      rowList: layout.rowList,
      pageNo: layout.pageNo,
      startRowIndex: 0,
      startIndex: 0,
      startX: layout.x + layout.padding[3],
      startY: layout.y + layout.padding[0],
      innerWidth: layout.innerWidth,
      zone: EditorZone.MAIN
    })
    layout.positionList = positionList
  }

  public getLayoutList(): ITextBoxLayout[] {
    return this.layoutList
  }

  public getPageLayoutList(pageNo: number): ITextBoxLayout[] {
    return this.layoutList.filter(layout => layout.pageNo === pageNo)
  }

  public getLayoutById(id: string): ITextBoxLayout | null {
    return this.layoutList.find(layout => layout.id === id) || null
  }

  // 上下文 index 始终指向正文锚点，实际编辑数据存放在锚点的 valueList 中
  public getLayoutByContext(
    elementList: IElement[],
    context: IPositionContext
  ): ITextBoxLayout | null {
    if (context.index === undefined) return null
    const element = elementList[context.index]
    if (element?.type !== ElementType.TEXT_BOX) return null
    return this.layoutMap.get(element) || null
  }

  public getValueListByContext(
    elementList: IElement[],
    context: IPositionContext
  ): IElement[] {
    return this.getLayoutByContext(elementList, context)?.valueList || []
  }

  public getRowListByContext(context: IPositionContext): IRow[] {
    return (
      this.getLayoutByContext(this.draw.getOriginalElementList(), context)
        ?.rowList || []
    )
  }

  public getPositionListByContext(
    context: IPositionContext
  ): IElementPosition[] {
    return (
      this.getLayoutByContext(this.draw.getOriginalElementList(), context)
        ?.positionList || []
    )
  }

  private _isHide(element: IElement) {
    return !!element.hide || this.draw.getTraceParticle().isTraceHidden(element)
  }

  private _getBorderWidth(element: IElement) {
    const borderWidth =
      element.textBox?.borderWidth ?? defaultTextBoxAttr.borderWidth
    return borderWidth * this.options.scale
  }

  // 外框吸附到设备像素：细边框落在像素边界时会被抗锯齿成粗细不均
  private _getDeviceRect(layout: ITextBoxLayout) {
    const pixelRatio = this.draw.getPagePixelRatio()
    const snap = (value: number) => Math.round(value * pixelRatio) / pixelRatio
    const x = snap(layout.x)
    const y = snap(layout.y)
    return {
      x,
      y,
      width: snap(layout.x + layout.width) - x,
      height: snap(layout.y + layout.height) - y
    }
  }

  public getPositionByXY(
    x: number,
    y: number,
    pageNo: number
  ): ICurrentPosition | null {
    if (!this.layoutList.length) return null
    const { scale } = this.options
    for (const layout of this.getPageLayoutList(pageNo)) {
      if (this._isHide(layout.element)) continue
      const { x: left, y: top, width, height } = layout
      if (x < left || x > left + width || y < top || y > top + height) {
        continue
      }
      // 边框区域命中：选中文本框本身
      const hitSize = Math.max(
        this._getBorderWidth(layout.element),
        TEXT_BOX_BORDER_SIZE * scale
      )
      if (
        x < left + hitSize ||
        x > left + width - hitSize ||
        y < top + hitSize ||
        y > top + height - hitSize
      ) {
        return {
          index: layout.index,
          isTextBoxObject: true,
          isDirectHit: true
        }
      }
      // 内容区域：定位到文本
      return this._getInnerPositionByXY(layout, x, y)
    }
    return null
  }

  // 内容区命中：下标为文本框 valueList 下标，超出下边框的内容不参与命中
  private _getInnerPositionByXY(
    layout: ITextBoxLayout,
    x: number,
    y: number
  ): ICurrentPosition {
    const { y: layoutY, height, padding, positionList } = layout
    const innerBottom = layoutY + height - padding[2]
    const createPosition = (
      textBoxValueIndex: number,
      hitLineStartIndex?: number,
      bidiAffinity?: BidiCaretAffinity
    ): ICurrentPosition => ({
      index: layout.index,
      isTextBox: true,
      textBoxId: layout.id,
      textBoxValueIndex,
      hitLineStartIndex,
      bidiAffinity
    })
    for (const position of positionList) {
      const {
        index,
        left,
        isFirstLetter,
        bidiLevel,
        coordinate: { leftTop, rightTop, leftBottom }
      } = position
      // 超出下边框的行不可见
      if (leftTop[1] >= innerBottom) break
      if (
        leftTop[0] - left <= x &&
        rightTop[0] >= x &&
        leftTop[1] <= y &&
        leftBottom[1] >= y
      ) {
        const element = layout.valueList[index]
        if (!element) continue
        let textBoxValueIndex = index
        let hitLineStartIndex: number | undefined
        let bidiAffinity: BidiCaretAffinity | undefined
        if (element.value !== ZERO) {
          const valueWidth = rightTop[0] - leftTop[0]
          const isRtl = bidiLevel !== undefined && bidiLevel % 2 === 1
          const isBefore = isRtl
            ? x > leftTop[0] + valueWidth / 2
            : x < leftTop[0] + valueWidth / 2
          if (bidiLevel !== undefined) {
            bidiAffinity = isBefore ? 'before' : 'after'
          }
          if (isBefore) {
            textBoxValueIndex = Math.max(index - 1, 0)
            if (isFirstLetter && index > 0) {
              hitLineStartIndex = index
            }
          }
        }
        return createPosition(
          textBoxValueIndex,
          hitLineStartIndex,
          bidiAffinity
        )
      }
    }
    // 点击行尾或行首空白时，命中当前行而不是内容末尾
    for (const lastLetter of positionList) {
      if (!lastLetter.isLastLetter) continue
      const { index, rowIndex, coordinate } = lastLetter
      // 超出下边框的行不可见
      if (coordinate.leftTop[1] >= innerBottom) break
      // 段前间距等行偏移区域（行内容上方offsetY空白）归属当前行
      const rowOffsetY = layout.rowList[rowIndex]?.offsetY || 0
      if (
        y < coordinate.leftTop[1] - rowOffsetY ||
        y > coordinate.leftBottom[1]
      ) {
        continue
      }
      const headPosition = positionList.find(
        position => position.rowIndex === rowIndex
      )!
      if (headPosition.bidiLevel !== undefined) {
        const caret = getNearestBidiCaret(
          positionList.filter(position => position.rowIndex === rowIndex),
          x
        )
        if (caret) {
          return createPosition(
            Math.max(caret.index, 0),
            caret.hitLineStartIndex,
            caret.affinity
          )
        }
      }
      if (x < headPosition.coordinate.leftTop[0]) {
        return createPosition(
          Math.max(headPosition.index - 1, 0),
          headPosition.index > 0 ? headPosition.index : undefined
        )
      }
      return createPosition(index)
    }
    // 点击内容下方空白：定位到内容末尾
    return createPosition(Math.max(positionList.length - 1, 0))
  }

  public insertTextBox(payload: IInsertTextBoxOption = {}): string | null {
    const position = this.draw.getPosition()
    const positionContext = position.getPositionContext()
    if (
      this.draw.isReadonly() ||
      this.draw.isDisabled() ||
      !this.draw.getRange().getIsCanInput() ||
      !this.draw.getZone().isMainActive() ||
      this.draw.getControl().getIsRangeWithinControl() ||
      positionContext.isTable ||
      positionContext.isFootnote ||
      positionContext.isShape ||
      positionContext.isTextBox
    ) {
      return null
    }
    const id = payload.id || getUUID()
    const { scale } = this.options
    const width = Math.max(
      payload.width ?? defaultTextBoxAttr.width,
      TEXT_BOX_MIN_SIZE
    )
    const height = Math.max(
      payload.height ?? defaultTextBoxAttr.height,
      TEXT_BOX_MIN_SIZE
    )
    const padding = <IPadding>(
      (payload.padding || defaultTextBoxAttr.padding).map(v => v)
    )
    // 缺省坐标：光标所在行的下方
    const cursorPosition = position.getCursorPosition()
    const [cursorX, cursorY] = cursorPosition?.coordinate.leftTop || [0, 0]
    const { width: pageWidth, height: pageHeight } = this.draw.getPageSize(
      this.draw.getPageNo()
    )
    const x = clamp(payload.x ?? cursorX / scale, 0, pageWidth / scale - width)
    const y = clamp(
      payload.y ?? (cursorY + (cursorPosition?.lineHeight || 0)) / scale,
      0,
      pageHeight / scale - height
    )
    this.draw.insertElementList([
      {
        type: ElementType.TEXT_BOX,
        value: '',
        id,
        width,
        height,
        valueList: deepClone(payload.value || []),
        textBox: {
          x,
          y,
          padding,
          borderColor: payload.borderColor ?? defaultTextBoxAttr.borderColor,
          borderWidth: payload.borderWidth ?? defaultTextBoxAttr.borderWidth,
          backgroundColor:
            payload.backgroundColor ?? defaultTextBoxAttr.backgroundColor
        }
      }
    ])
    // 定位到文本框内容，可直接输入
    if (this.getLayoutById(id)) {
      this.locationTextBox(id)
    }
    return id
  }

  public setTextBoxValue(payload: ISetTextBoxValueOption) {
    if (this.draw.isReadonly() || this.draw.isDisabled()) return
    const layout = this.getLayoutById(payload.id)
    if (!layout) return
    const value = deepClone(payload.value)
    formatElementList(value, {
      editorOptions: this.options,
      isForceCompensation: true
    })
    layout.element.valueList = value
    // 内容变化不影响正文排版，仅重算内嵌排版
    this.refreshLayout(layout)
    this.draw.render({
      curIndex: this.draw.getRange().getRange().startIndex,
      isCompute: false,
      isSetCursor: true
    })
  }

  public getTextBoxValue(
    payload: IGetTextBoxValueOption
  ): IGetTextBoxValueResult | null {
    const layout = this.getLayoutById(payload.id)
    if (!layout) return null
    return {
      id: payload.id,
      value: zipElementList(layout.element.valueList || [])
    }
  }

  public setTextBoxProperties(payload: ISetTextBoxPropertiesOption) {
    if (this.draw.isReadonly() || this.draw.isDisabled()) return
    const layout = this.getLayoutById(payload.id)
    if (!layout) return
    const { element } = layout
    const { width, height, ...attr } = payload
    if (width !== undefined) {
      element.width = Math.max(width, TEXT_BOX_MIN_SIZE)
    }
    if (height !== undefined) {
      element.height = Math.max(height, TEXT_BOX_MIN_SIZE)
    }
    element.textBox = {
      ...(element.textBox || {}),
      ...attr
    }
    // 几何变化不影响正文排版，仅重算内嵌排版
    this.refreshLayout(layout)
    this.draw.render({ isCompute: false, isSetCursor: false })
  }

  public locationTextBox(id: string, options: ILocationTextBoxOption = {}) {
    const layout = this.getLayoutById(id)
    if (!layout) return
    this.draw.getZone().setZone(EditorZone.MAIN)
    const position = this.draw.getPosition()
    let index: number
    if (options.isSelectObject) {
      position.setPositionContext({
        isTable: false,
        isTextBoxObject: true,
        isDirectHit: true,
        index: layout.index
      })
      index = layout.index
    } else {
      // 锚点使用正文下标，文本框内容使用 valueList 下标
      position.setPositionContext({
        isTable: false,
        isTextBox: true,
        index: layout.index
      })
      index = Math.max(layout.positionList.length - 1, 0)
    }
    this.draw.getRange().setRange(index, index)
    this.draw.render({
      curIndex: index,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  // 删除当前文本框（光标在内容内或文本框被选中）
  public deleteTextBox() {
    if (this.draw.isReadonly() || this.draw.isDisabled()) return
    const position = this.draw.getPosition()
    const layout = this.getLayoutByContext(
      this.draw.getOriginalElementList(),
      position.getPositionContext()
    )
    if (!layout) return
    this.draw.deleteElementList(
      this.draw.getOriginalMainElementList(),
      layout.index,
      1
    )
    const curIndex = Math.max(layout.index - 1, 0)
    position.setPositionContext({
      isTable: false,
      index: curIndex
    })
    this.draw.getRange().setRange(curIndex, curIndex)
    this.draw.render({
      curIndex,
      isSetCursor: true
    })
  }

  // 退出文本框内容编辑改为选中文本框本身；已选中时取消选中
  public exitTextBox() {
    const position = this.draw.getPosition()
    const positionContext = position.getPositionContext()
    if (positionContext.isTextBox) {
      const layout = this.getLayoutByContext(
        this.draw.getOriginalElementList(),
        positionContext
      )
      if (layout) {
        this.locationTextBox(layout.id, { isSelectObject: true })
      }
    } else if (positionContext.isTextBoxObject) {
      const index = positionContext.index || 0
      position.setPositionContext({
        isTable: false,
        index
      })
      this.draw.getRange().setRange(index, index)
      this.draw.render({
        curIndex: index,
        isCompute: false,
        isSubmitHistory: false
      })
    }
  }

  // 拖动到其他页时把锚点移动到落点所在段落，返回锚点新下标
  public moveAnchor(
    layout: ITextBoxLayout,
    x: number,
    y: number,
    pageNo: number
  ): number | null {
    const position = this.draw.getPosition()
    const elementList = this.draw.getOriginalMainElementList()
    // 排除被拖动的文本框自身
    const sourcePageNo = layout.pageNo
    layout.pageNo = -1
    const { index, zone } = position.getPositionByXY({ x, y, pageNo })
    layout.pageNo = sourcePageNo
    // 落点所在段落的段尾
    let insertIndex = index
    if (!~index) {
      // 落点在页眉/页脚：取目标页首/末行所在段落
      const pageRowList = this.draw.getPageRowList()[pageNo] || []
      const row =
        zone === EditorZone.HEADER
          ? pageRowList[0]
          : zone === EditorZone.FOOTER
            ? pageRowList[pageRowList.length - 1]
            : null
      if (!row) return null
      insertIndex = row.startIndex + row.elementList.length - 1
    }
    while (insertIndex < elementList.length - 1) {
      const element = elementList[insertIndex]
      if (element.value === ZERO && !element.listWrap) break
      insertIndex++
    }
    const { element } = layout
    const sourceIndex = layout.index
    this.draw.spliceElementList(elementList, sourceIndex, 1, undefined, {
      isIgnoreDeletedRule: true
    })
    const targetIndex =
      sourceIndex < insertIndex ? insertIndex - 1 : insertIndex
    this.draw.spliceElementList(elementList, targetIndex, 0, [element])
    return targetIndex
  }

  public render(ctx: IRenderContext, pageNo: number) {
    if (!this.layoutList.length) return
    const positionContext = this.draw.getPosition().getPositionContext()
    for (const layout of this.getPageLayoutList(pageNo)) {
      const { element } = layout
      if (this._isHide(element)) continue
      const { x, y, width, height } = this._getDeviceRect(layout)
      const {
        backgroundColor = defaultTextBoxAttr.backgroundColor,
        borderColor
      } = element.textBox || {}
      ctx.save()
      // 超出文本框的内容裁剪
      ctx.beginPath()
      ctx.rect(x, y, width, height)
      ctx.clip()
      ctx.fillStyle = backgroundColor
      ctx.fillRect(x, y, width, height)
      // 独立容器标识避免与正文及其他文本框的绘制节点冲突
      const containerKey = `text-box:${layout.id}`
      ctx.beginGroup?.(containerKey, 'group')
      this.draw.drawRow(ctx, {
        elementList: layout.valueList,
        positionList: layout.positionList,
        rowList: layout.rowList,
        pageNo,
        startIndex: 0,
        innerWidth: layout.innerWidth,
        zone: EditorZone.MAIN,
        keyContext: { containerKey },
        // 仅文本框内容处于编辑态时绘制其选区
        isDrawRange:
          !!positionContext.isTextBox && positionContext.index === layout.index,
        isRangeInPlace: true
      })
      ctx.endGroup?.()
      ctx.restore()
      const borderWidth = this._getBorderWidth(element)
      if (borderWidth > 0) {
        ctx.strokeStyle = borderColor || defaultTextBoxAttr.borderColor
        ctx.lineWidth = borderWidth
        ctx.strokeRect(
          x + borderWidth / 2,
          y + borderWidth / 2,
          width - borderWidth,
          height - borderWidth
        )
      }
    }
  }
}
