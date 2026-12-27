import { ZERO } from '../../../../dataset/constant/Common'
import {
  defaultShapeAttr,
  SHAPE_DEFAULT_HEIGHT,
  SHAPE_DEFAULT_SIZE,
  SHAPE_MIN_SIZE
} from '../../../../dataset/constant/Shape'
import { ImageDisplay } from '../../../../dataset/enum/Common'
import { EditorZone } from '../../../../dataset/enum/Editor'
import { ElementType } from '../../../../dataset/enum/Element'
import { RowFlex } from '../../../../dataset/enum/Row'
import { ShapeType } from '../../../../dataset/enum/Shape'
import type { DeepRequired } from '../../../../interface/Common'
import type { IEditorOption } from '../../../../interface/Editor'
import type { IElement, IElementPosition } from '../../../../interface/Element'
import type {
  ICurrentPosition,
  IPositionContext
} from '../../../../interface/Position'
import type { IRow } from '../../../../interface/Row'
import type { BidiCaretAffinity } from '../../../../interface/Range'
import type {
  ICustomShape,
  IInsertShapeOption,
  ILocationShapeOption,
  ISetShapePropertiesOption
} from '../../../../interface/Shape'
import { clamp, getUUID } from '../../../../utils'
import { formatElementList, getIsShapeInFlow } from '../../../../utils/element'
import { getRotatedRectSize } from '../../../../utils/image'
import { getNearestBidiCaret } from '../../../bidi/resolver/BidiCaret'
import type { IRenderContext } from '../../../render/model/RenderContext'
import { Draw } from '../../Draw'
import { drawShapePath, isLineShape } from './ShapePath'

const SHAPE_TEXT_PADDING = 6

export interface IShapeLayout {
  id: string
  element: IElement
  index: number
  pageNo: number
  valueList: IElement[]
  rowList: IRow[]
  // 光标与键盘导航使用页内坐标，绘制使用形状局部坐标
  positionList: IElementPosition[]
  localPositionList: IElementPosition[]
  innerWidth: number
  // 缓存未变化的文字排版，移动和旋转时只更新页内坐标
  sourceValueList?: IElement[]
  sourceInnerWidth?: number
  sourceHeight?: number
  sourcePageNo?: number
  sourceX?: number
  sourceY?: number
  sourceRotation?: number
  // 以下均为缩放后的页内坐标
  x: number
  y: number
  width: number
  height: number
}

/** 管理浮动形状锚点、矢量渲染、内嵌文字排版和拖曳创建草稿。 */
export class ShapeParticle {
  private draw: Draw
  private options: DeepRequired<IEditorOption>
  private layoutMap: Map<IElement, IShapeLayout>
  private layoutList: IShapeLayout[]
  private customShapeList: ICustomShape[]
  private draftType: ShapeType | string | null
  private draftLayout: IShapeLayout | null

  constructor(draw: Draw) {
    this.draw = draw
    this.options = draw.getOptions()
    this.layoutMap = new Map()
    this.layoutList = []
    this.customShapeList = []
    this.draftType = null
    this.draftLayout = null
  }

  public registerShapeList(payload: ICustomShape[]) {
    payload.forEach(shape => {
      const index = this.customShapeList.findIndex(
        item => item.type === shape.type
      )
      if (~index) {
        this.customShapeList[index] = shape
      } else {
        this.customShapeList.push(shape)
      }
    })
    if (!payload.length) return
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false,
      isSetCursor: false
    })
  }

  public isLineShape(type: ShapeType | string) {
    return isLineShape(type, this.customShapeList)
  }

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
      localPositionList: [],
      innerWidth: 0,
      x: 0,
      y: 0,
      width: 0,
      height: 0
    })
  }

  public compute() {
    this.layoutList = []
    if (!this.layoutMap.size) return
    const visitedSet = new Set<IElement>()
    const pageRowList = this.draw.getPageRowList()
    const positionContext = this.draw.getPosition().getPositionContext()
    for (let pageNo = 0; pageNo < pageRowList.length; pageNo++) {
      for (const row of pageRowList[pageNo]) {
        for (let j = 0; j < row.elementList.length; j++) {
          const element = row.elementList[j]
          if (element.type !== ElementType.SHAPE) continue
          visitedSet.add(element)
          const layout = this.layoutMap.get(element)
          if (!layout) continue
          layout.index = row.startIndex + j
          layout.pageNo = pageNo
          // 仅当前编辑形状的 valueList 可能被原地修改，其他形状复用排版
          if (
            positionContext.isShape &&
            positionContext.index === layout.index
          ) {
            layout.rowList = []
          }
          this.refreshLayout(layout)
          this.layoutList.push(layout)
        }
      }
    }
    for (const element of this.layoutMap.keys()) {
      if (!visitedSet.has(element)) this.layoutMap.delete(element)
    }
  }

  private _createValueList(text = ''): IElement[] {
    const valueList = Array.from(text).map(value => ({ value }))
    formatElementList(valueList, {
      editorOptions: this.options,
      isForceCompensation: true
    })
    return valueList
  }

  private _ensureValueList(element: IElement): IElement[] {
    const shape = element.shape!
    if (!element.valueList?.length) {
      element.valueList = this._createValueList(shape.text || '')
    }
    const fontSize = shape.fontSize ?? defaultShapeAttr.fontSize
    const color = shape.textColor ?? defaultShapeAttr.textColor
    element.valueList.forEach(item => {
      item.rowFlex = RowFlex.CENTER
      item.size ??= fontSize
      item.color ??= color
    })
    return element.valueList
  }

  // 行内占位为旋转外接框，本体在外接框内居中
  private _applyInlinePosition(layout: IShapeLayout, x: number, y: number) {
    const outerSize = getRotatedRectSize(
      layout.width,
      layout.height,
      layout.element.shape?.rotation || 0
    )
    layout.x = x + (outerSize.width - layout.width) / 2
    layout.y = y + (outerSize.height - layout.height) / 2
  }

  public refreshLayout(layout: IShapeLayout) {
    const { element } = layout
    const shape = element.shape
    if (!shape) return
    const { scale } = this.options
    layout.width =
      Math.max(element.width || SHAPE_DEFAULT_SIZE, SHAPE_MIN_SIZE) * scale
    layout.height =
      Math.max(element.height || SHAPE_DEFAULT_HEIGHT, SHAPE_MIN_SIZE) * scale
    if (getIsShapeInFlow(element)) {
      // 行内形状坐标取自行内排版位置（含行内垂直偏移）
      const anchorPosition = this.draw.getPosition().getOriginalPositionList()[
        layout.index
      ]
      const [anchorX, anchorY] = anchorPosition?.coordinate.leftTop || [0, 0]
      this._applyInlinePosition(
        layout,
        anchorX,
        anchorY + (anchorPosition?.ascent || 0)
      )
    } else if (shape.x === undefined || shape.y === undefined) {
      const anchorPosition = this.draw.getPosition().getOriginalPositionList()[
        layout.index
      ]
      const [anchorX, anchorY] = anchorPosition?.coordinate.leftTop || [0, 0]
      layout.x = (shape.x ?? anchorX / scale) * scale
      layout.y = (shape.y ?? anchorY / scale) * scale
    } else {
      layout.x = shape.x * scale
      layout.y = shape.y * scale
    }
    const valueList = element.valueList?.length
      ? element.valueList
      : this._createValueList(shape.text || '')
    layout.innerWidth = Math.max(
      layout.width - SHAPE_TEXT_PADDING * 2 * scale,
      1
    )
    const isTextDirty =
      !layout.rowList.length ||
      layout.sourceValueList !== valueList ||
      layout.sourceInnerWidth !== layout.innerWidth
    if (isTextDirty) {
      element.valueList = valueList
      layout.valueList = this._ensureValueList(element)
      // 首个零宽字符只是排版补偿；内部换行还原为换行符
      shape.text = layout.valueList
        .slice(layout.valueList[0]?.value === ZERO ? 1 : 0)
        .map(item => (item.value === ZERO ? '\n' : item.value))
        .join('')
      layout.rowList = this.draw.computeRowList({
        innerWidth: layout.innerWidth,
        elementList: layout.valueList,
        isFromTable: true
      })
      layout.sourceValueList = layout.valueList
      layout.sourceInnerWidth = layout.innerWidth
    }
    const isPositionDirty =
      isTextDirty ||
      layout.sourceHeight !== layout.height ||
      layout.sourcePageNo !== layout.pageNo
    if (isPositionDirty) {
      const contentHeight = layout.rowList.reduce(
        (height, row) => height + row.height,
        0
      )
      const startY = Math.max(
        -layout.height / 2 + SHAPE_TEXT_PADDING * scale,
        -contentHeight / 2
      )
      const localPositionList: IElementPosition[] = []
      this.draw.getPosition().computePageRowPosition({
        positionList: localPositionList,
        rowList: layout.rowList,
        pageNo: layout.pageNo,
        startRowIndex: 0,
        startIndex: 0,
        startX: -layout.innerWidth / 2,
        startY,
        innerWidth: layout.innerWidth,
        zone: EditorZone.MAIN
      })
      layout.localPositionList = localPositionList
      layout.sourceHeight = layout.height
      layout.sourcePageNo = layout.pageNo
    }
    const rotation = shape.rotation || 0
    const isPagePositionDirty =
      isPositionDirty ||
      layout.sourceX !== layout.x ||
      layout.sourceY !== layout.y ||
      layout.sourceRotation !== rotation
    if (isPagePositionDirty) {
      const cx = layout.x + layout.width / 2
      const cy = layout.y + layout.height / 2
      const angle = (rotation * Math.PI) / 180
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const toPagePoint = (point: number[]) => {
        const [x, y] = point
        return [cx + x * cos - y * sin, cy + x * sin + y * cos]
      }
      layout.positionList = layout.localPositionList.map(position => ({
        ...position,
        coordinate: {
          leftTop: toPagePoint(position.coordinate.leftTop),
          leftBottom: toPagePoint(position.coordinate.leftBottom),
          rightTop: toPagePoint(position.coordinate.rightTop),
          rightBottom: toPagePoint(position.coordinate.rightBottom)
        }
      }))
      layout.sourceX = layout.x
      layout.sourceY = layout.y
      layout.sourceRotation = rotation
    }
  }

  public getPageLayoutList(pageNo: number): IShapeLayout[] {
    return this.layoutList.filter(layout => layout.pageNo === pageNo)
  }

  public getLayoutById(id: string): IShapeLayout | null {
    return this.layoutList.find(layout => layout.id === id) || null
  }

  public getLayoutByContext(
    elementList: IElement[],
    context: IPositionContext
  ): IShapeLayout | null {
    if (context.index === undefined) return null
    const element = elementList[context.index]
    if (element?.type !== ElementType.SHAPE) return null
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

  public getPositionByXY(
    x: number,
    y: number,
    pageNo: number,
    displays?: ImageDisplay[]
  ): ICurrentPosition | null {
    const pageLayoutList = this.getPageLayoutList(pageNo)
    const positionContext = this.draw.getPosition().getPositionContext()
    for (let i = pageLayoutList.length - 1; i >= 0; i--) {
      const layout = pageLayoutList[i]
      const { element } = layout
      if (element.hide || this.draw.getTraceParticle().isTraceHidden(element)) {
        continue
      }
      if (
        displays &&
        !displays.includes(element.shapeDisplay ?? ImageDisplay.FLOAT_TOP)
      ) {
        continue
      }
      const point = this._toLocalPoint(layout, x, y)
      const padding = this.isLineShape(element.shape!.type)
        ? Math.max(8, (element.shape!.strokeWidth ?? 2) * this.options.scale)
        : 0
      if (
        point.x < -padding ||
        point.x > layout.width + padding ||
        point.y < -padding ||
        point.y > layout.height + padding
      ) {
        continue
      }
      if (
        positionContext.isShape &&
        positionContext.index === layout.index &&
        !this.isLineShape(element.shape!.type)
      ) {
        return this._getInnerPositionByXY(
          layout,
          point.x - layout.width / 2,
          point.y - layout.height / 2
        )
      }
      return {
        index: layout.index,
        isShapeObject: true,
        isDirectHit: true
      }
    }
    return null
  }

  private _getInnerPositionByXY(
    layout: IShapeLayout,
    x: number,
    y: number
  ): ICurrentPosition {
    const innerBottom =
      layout.height / 2 - SHAPE_TEXT_PADDING * this.options.scale
    const createPosition = (
      shapeValueIndex: number,
      hitLineStartIndex?: number,
      bidiAffinity?: BidiCaretAffinity
    ): ICurrentPosition => ({
      index: layout.index,
      isShape: true,
      shapeId: layout.id,
      shapeValueIndex,
      hitLineStartIndex,
      bidiAffinity
    })
    const positionList = layout.localPositionList
    for (const position of positionList) {
      const {
        index,
        left,
        isFirstLetter,
        bidiLevel,
        coordinate: { leftTop, rightTop, leftBottom }
      } = position
      if (leftTop[1] >= innerBottom) break
      if (
        leftTop[0] - left <= x &&
        rightTop[0] >= x &&
        leftTop[1] <= y &&
        leftBottom[1] >= y
      ) {
        const element = layout.valueList[index]
        if (!element) continue
        let shapeValueIndex = index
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
            shapeValueIndex = Math.max(index - 1, 0)
            if (isFirstLetter && index > 0) hitLineStartIndex = index
          }
        }
        return createPosition(shapeValueIndex, hitLineStartIndex, bidiAffinity)
      }
    }
    for (const lastLetter of positionList) {
      if (!lastLetter.isLastLetter) continue
      const { index, rowIndex, coordinate } = lastLetter
      if (coordinate.leftTop[1] >= innerBottom) break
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
    return createPosition(Math.max(positionList.length - 1, 0))
  }

  public enterEdit(x: number, y: number, pageNo: number) {
    if (this.draw.isReadonly() || this.draw.isDisabled()) return
    const hit = this.getPositionByXY(x, y, pageNo)
    if (!hit) return
    const layout = this.getLayoutByContext(this.draw.getOriginalElementList(), {
      isTable: false,
      index: hit.index
    })
    if (!layout || this.isLineShape(layout.element.shape!.type)) return
    const point = this._toLocalPoint(layout, x, y)
    const innerPosition = this._getInnerPositionByXY(
      layout,
      point.x - layout.width / 2,
      point.y - layout.height / 2
    )
    const index = innerPosition.shapeValueIndex || 0
    this.draw.getZone().setZone(EditorZone.MAIN)
    this.draw.getPosition().setPositionContext({
      isTable: false,
      isShape: true,
      index: layout.index
    })
    this.draw.getRange().setRange(index, index)
    this.draw.render({
      curIndex: index,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  private _toLocalPoint(layout: IShapeLayout, x: number, y: number) {
    const cx = layout.x + layout.width / 2
    const cy = layout.y + layout.height / 2
    const angle = -((layout.element.shape?.rotation || 0) * Math.PI) / 180
    const dx = x - cx
    const dy = y - cy
    return {
      x: layout.width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: layout.height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle)
    }
  }

  public insertShape(payload: IInsertShapeOption): string | null {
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
      positionContext.isTextBox ||
      positionContext.isShape
    ) {
      return null
    }
    const {
      id: payloadId,
      type,
      width: payloadWidth,
      height: payloadHeight,
      x: payloadX,
      y: payloadY,
      ...attr
    } = payload
    const id = payloadId || getUUID()
    const { scale } = this.options
    const isLine = this.isLineShape(type)
    const width = Math.max(payloadWidth ?? SHAPE_DEFAULT_SIZE, SHAPE_MIN_SIZE)
    const height = Math.max(
      payloadHeight ?? (isLine ? 0 : SHAPE_DEFAULT_HEIGHT),
      SHAPE_MIN_SIZE
    )
    const cursorPosition = position.getCursorPosition()
    const [cursorX, cursorY] = cursorPosition?.coordinate.leftTop || [0, 0]
    const { width: pageWidth, height: pageHeight } = this.draw.getPageSize(
      this.draw.getPageNo()
    )
    const x = clamp(
      payloadX ?? cursorX / scale,
      0,
      Math.max(pageWidth / scale - width, 0)
    )
    const y = clamp(
      payloadY ?? (cursorY + (cursorPosition?.lineHeight || 0)) / scale,
      0,
      Math.max(pageHeight / scale - height, 0)
    )
    const element: IElement = {
      type: ElementType.SHAPE,
      value: '',
      id,
      width,
      height,
      shape: {
        ...attr,
        type,
        x,
        y,
        fillColor: attr.fillColor ?? defaultShapeAttr.fillColor,
        strokeColor: attr.strokeColor ?? defaultShapeAttr.strokeColor,
        strokeWidth: attr.strokeWidth ?? defaultShapeAttr.strokeWidth,
        opacity: clamp(attr.opacity ?? defaultShapeAttr.opacity, 0, 1),
        fillOpacity: clamp(
          attr.fillOpacity ?? defaultShapeAttr.fillOpacity,
          0,
          1
        ),
        strokeOpacity: clamp(
          attr.strokeOpacity ?? defaultShapeAttr.strokeOpacity,
          0,
          1
        )
      }
    }
    element.valueList = this._createValueList(attr.text || '')
    this.draw.insertElementList([element])
    this.locationShape(id)
    return id
  }

  public setShapeProperties(payload: ISetShapePropertiesOption) {
    if (this.draw.isReadonly() || this.draw.isDisabled()) return
    const {
      id,
      width,
      height,
      opacity,
      fillOpacity,
      strokeOpacity,
      strokeWidth,
      dashArray,
      text,
      textColor,
      fontSize,
      ...attr
    } = payload
    const layout = this.getLayoutById(id)
    if (!layout) return
    const { element } = layout
    if (width !== undefined) {
      element.width = Math.max(width, SHAPE_MIN_SIZE)
    }
    if (height !== undefined) {
      element.height = Math.max(height, SHAPE_MIN_SIZE)
    }
    element.shape = { ...element.shape!, ...attr }
    if (text !== undefined) {
      element.valueList = this._createValueList(text)
      layout.rowList = []
    }
    if (textColor !== undefined || fontSize !== undefined) {
      if (textColor !== undefined) element.shape.textColor = textColor
      if (fontSize !== undefined) element.shape.fontSize = fontSize
      const valueList = this._ensureValueList(element)
      valueList.forEach(item => {
        if (textColor !== undefined) item.color = textColor
        if (fontSize !== undefined) item.size = fontSize
      })
      layout.rowList = []
    }
    if (opacity !== undefined) {
      element.shape.opacity = clamp(opacity, 0, 1)
    }
    if (fillOpacity !== undefined) {
      element.shape.fillOpacity = clamp(fillOpacity, 0, 1)
    }
    if (strokeOpacity !== undefined) {
      element.shape.strokeOpacity = clamp(strokeOpacity, 0, 1)
    }
    if (strokeWidth !== undefined) {
      element.shape.strokeWidth = Math.max(strokeWidth, 0)
    }
    if (dashArray !== undefined) {
      element.shape.dashArray = dashArray.map(value => Math.max(value, 0))
    }
    this.refreshLayout(layout)
    this.draw.render({ isCompute: false, isSetCursor: false })
  }

  public locationShape(id: string, options: ILocationShapeOption = {}) {
    const layout = this.getLayoutById(id)
    if (!layout) return
    this.draw.getZone().setZone(EditorZone.MAIN)
    const position = this.draw.getPosition()
    const isSelectObject = options.isSelectObject !== false
    const index = isSelectObject
      ? layout.index
      : Math.max(layout.positionList.length - 1, 0)
    position.setPositionContext({
      isTable: false,
      isShape: !isSelectObject,
      isShapeObject: isSelectObject,
      isDirectHit: isSelectObject,
      index: layout.index
    })
    this.draw.getRange().setRange(index, index)
    this.draw.render({
      curIndex: index,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  public deleteShape() {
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
    position.setPositionContext({ isTable: false, index: curIndex })
    this.draw.getRange().setRange(curIndex, curIndex)
    this.draw.render({ curIndex, isSetCursor: true })
  }

  public exitShape() {
    if (this.draftType) {
      this.cancelShape()
      return
    }
    const position = this.draw.getPosition()
    const context = position.getPositionContext()
    if (context.isShape) {
      const layout = this.getLayoutByContext(
        this.draw.getOriginalElementList(),
        context
      )
      if (layout) this.locationShape(layout.id, { isSelectObject: true })
      return
    }
    if (!context.isShapeObject) return
    const index = context.index || 0
    position.setPositionContext({ isTable: false, index })
    this.draw.getRange().setRange(index, index)
    this.draw.render({
      curIndex: index,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  public moveAnchor(
    layout: IShapeLayout,
    x: number,
    y: number,
    pageNo: number
  ): number | null {
    const position = this.draw.getPosition()
    const elementList = this.draw.getOriginalMainElementList()
    const sourcePageNo = layout.pageNo
    layout.pageNo = -1
    const { index, zone } = position.getPositionByXY({ x, y, pageNo })
    layout.pageNo = sourcePageNo
    let insertIndex = index
    if (!~index) {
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

  public startShape(type: ShapeType | string): boolean {
    if (
      this.draw.isReadonly() ||
      this.draw.isDisabled() ||
      !this.draw.getZone().isMainActive()
    ) {
      return false
    }
    this.draftType = type
    this.draftLayout = null
    this.draw.getContainer().classList.add('is-shape-drawing')
    return true
  }

  public getIsShapeDrawing(): boolean {
    return !!this.draftType
  }

  public beginShape(x: number, y: number, pageNo: number) {
    if (!this.draftType) return
    const { scale } = this.options
    const element: IElement = {
      id: 'shape-draft',
      type: ElementType.SHAPE,
      value: '',
      width: SHAPE_MIN_SIZE,
      height: SHAPE_MIN_SIZE,
      shape: {
        type: this.draftType,
        x: x / scale,
        y: y / scale,
        fillColor: defaultShapeAttr.fillColor,
        strokeColor: defaultShapeAttr.strokeColor,
        strokeWidth: defaultShapeAttr.strokeWidth
      }
    }
    this.draftLayout = {
      id: element.id!,
      element,
      index: -1,
      pageNo,
      valueList: [],
      rowList: [],
      positionList: [],
      localPositionList: [],
      innerWidth: 0,
      x,
      y,
      width: SHAPE_MIN_SIZE * scale,
      height: SHAPE_MIN_SIZE * scale
    }
  }

  public updateShape(x: number, y: number, shiftKey: boolean) {
    const layout = this.draftLayout
    if (!layout) return
    const { scale } = this.options
    const startX = layout.element.shape!.x!
    const startY = layout.element.shape!.y!
    let dx = x / scale - startX
    let dy = y / scale - startY
    const type = layout.element.shape!.type
    if (shiftKey) {
      if (this.isLineShape(type)) {
        const length = Math.hypot(dx, dy)
        const angle =
          Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
        dx = length * Math.cos(angle)
        dy = length * Math.sin(angle)
      } else {
        const size = Math.max(Math.abs(dx), Math.abs(dy))
        dx = Math.sign(dx || 1) * size
        dy = Math.sign(dy || 1) * size
      }
    }
    layout.element.width = Math.max(Math.abs(dx), SHAPE_MIN_SIZE)
    layout.element.height = Math.max(Math.abs(dy), SHAPE_MIN_SIZE)
    layout.element.shape!.x = startX + Math.min(dx, 0)
    layout.element.shape!.y = startY + Math.min(dy, 0)
    layout.element.shape!.flipHorizontal = dx < 0
    layout.element.shape!.flipVertical = dy < 0
    this.refreshLayout(layout)
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false,
      isSetCursor: false
    })
  }

  public finishShape(): string | null {
    const layout = this.draftLayout
    if (!layout) {
      this.cancelShape()
      return null
    }
    const { element, pageNo } = layout
    const shape = element.shape!
    const isLine = this.isLineShape(shape.type)
    const minDraftSize = 3
    const isClick =
      (element.width || 0) < minDraftSize &&
      (element.height || 0) < minDraftSize
    const payload: IInsertShapeOption = {
      ...shape,
      width: isClick ? SHAPE_DEFAULT_SIZE : element.width,
      height: isClick
        ? isLine
          ? SHAPE_MIN_SIZE
          : SHAPE_DEFAULT_HEIGHT
        : element.height
    }
    this.draw.setPageNo(pageNo)
    this.draftType = null
    this.draftLayout = null
    this.draw.getContainer().classList.remove('is-shape-drawing')
    return this.insertShape(payload)
  }

  public cancelShape() {
    if (!this.draftType && !this.draftLayout) return
    this.draftType = null
    this.draftLayout = null
    this.draw.getContainer().classList.remove('is-shape-drawing')
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false,
      isSetCursor: false
    })
  }

  public render(
    ctx: IRenderContext,
    pageNo: number,
    displays?: ImageDisplay[]
  ) {
    const layoutList = this.getPageLayoutList(pageNo)
    if (this.draftLayout?.pageNo === pageNo) {
      layoutList.push(this.draftLayout)
    }
    for (const layout of layoutList) {
      const { element } = layout
      if (element.hide || this.draw.getTraceParticle().isTraceHidden(element)) {
        continue
      }
      // 按显示模式分层绘制，行内形状由 drawRow 绘制
      if (
        displays &&
        !displays.includes(element.shapeDisplay ?? ImageDisplay.FLOAT_TOP)
      ) {
        continue
      }
      this._renderShape(ctx, layout)
      this._renderText(ctx, layout)
    }
  }

  public renderInline(
    ctx: IRenderContext,
    element: IElement,
    x: number,
    y: number
  ) {
    const layout = this.layoutMap.get(element)
    if (!layout) return
    if (element.hide || this.draw.getTraceParticle().isTraceHidden(element)) {
      return
    }
    this._applyInlinePosition(layout, x, y)
    this._renderShape(ctx, layout)
    this._renderText(ctx, layout)
  }

  private _renderShape(ctx: IRenderContext, layout: IShapeLayout) {
    const { element, x, y, width, height } = layout
    const shape = element.shape!
    const { scale } = this.options
    ctx.save()
    const opacity = shape.opacity ?? defaultShapeAttr.opacity
    ctx.globalAlpha = opacity
    ctx.translate(x + width / 2, y + height / 2)
    ctx.rotate(((shape.rotation || 0) * Math.PI) / 180)
    ctx.scale(shape.flipHorizontal ? -1 : 1, shape.flipVertical ? -1 : 1)
    ctx.beginPath()
    drawShapePath(ctx, shape.type, -width / 2, -height / 2, width, height, {
      properties: shape.properties,
      customShapeList: this.customShapeList
    })
    if (!this.isLineShape(shape.type) && shape.fillColor !== 'transparent') {
      ctx.globalAlpha =
        opacity * (shape.fillOpacity ?? defaultShapeAttr.fillOpacity)
      ctx.fillStyle = shape.fillColor ?? defaultShapeAttr.fillColor
      ctx.fill()
    }
    const strokeWidth = shape.strokeWidth ?? defaultShapeAttr.strokeWidth
    if (strokeWidth > 0) {
      ctx.globalAlpha =
        opacity * (shape.strokeOpacity ?? defaultShapeAttr.strokeOpacity)
      ctx.strokeStyle = shape.strokeColor ?? defaultShapeAttr.strokeColor
      ctx.lineWidth = strokeWidth * scale
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctx.setLineDash((shape.dashArray || []).map(value => value * scale))
      ctx.stroke()
    }
    ctx.restore()
  }

  private _renderText(ctx: IRenderContext, layout: IShapeLayout) {
    const { element, x, y, width, height } = layout
    const shape = element.shape!
    if (this.isLineShape(shape.type) || !layout.valueList.length) return
    const { scale } = this.options
    const positionContext = this.draw.getPosition().getPositionContext()
    const padding = SHAPE_TEXT_PADDING * scale
    ctx.save()
    ctx.globalAlpha = shape.opacity ?? defaultShapeAttr.opacity
    ctx.translate(x + width / 2, y + height / 2)
    ctx.rotate(((shape.rotation || 0) * Math.PI) / 180)
    ctx.beginPath()
    ctx.rect(
      -width / 2 + padding,
      -height / 2 + padding,
      Math.max(width - padding * 2, 0),
      Math.max(height - padding * 2, 0)
    )
    ctx.clip()
    const containerKey = `shape:${layout.id}`
    ctx.beginGroup?.(containerKey, 'group')
    this.draw.drawRow(ctx, {
      elementList: layout.valueList,
      positionList: layout.localPositionList,
      rowList: layout.rowList,
      pageNo: layout.pageNo,
      startIndex: 0,
      innerWidth: layout.innerWidth,
      zone: EditorZone.MAIN,
      keyContext: { containerKey },
      isDrawRange:
        !!positionContext.isShape && positionContext.index === layout.index,
      isRangeInPlace: true
    })
    ctx.endGroup?.()
    ctx.restore()
  }
}
