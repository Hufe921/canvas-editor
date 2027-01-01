import { ElementType, ListStyle, RowFlex, VerticalAlign } from '../..'
import { EPSILON, ZERO } from '../../dataset/constant/Common'
import { ControlComponent } from '../../dataset/enum/Control'
import {
  IComputePageRowPositionPayload,
  IComputePageRowPositionResult,
  IComputePositionListPayload,
  IComputeRowPositionPayload,
  IFloatPosition,
  IGetFloatPositionByXYPayload,
  ISetSurroundPositionPayload
} from '../../interface/Position'
import { IEditorOption } from '../../interface/Editor'
import { IElement, IElementPosition } from '../../interface/Element'
import { IRow } from '../../interface/Row'
import { BidiCaretAffinity, IRange } from '../../interface/Range'
import { ITd } from '../../interface/table/Td'
import {
  ICurrentPosition,
  IGetPositionByXYPayload,
  IPositionContext,
  ITablePositionContext
} from '../../interface/Position'
import { Draw } from '../draw/Draw'
import { EditorMode, EditorZone } from '../../dataset/enum/Editor'
import { TextDirection } from '../../dataset/enum/TextDirection'
import { BidiResolver } from '../bidi/resolver/BidiResolver'
import { getNearestBidiCaret } from '../bidi/resolver/BidiCaret'
import { deepClone, isRectIntersect } from '../../utils'
import { getRotatedRectSize } from '../../utils/image'
import { getTableTopOffset, getTableVisualLeftTop } from '../../utils/table'
import { ImageDisplay } from '../../dataset/enum/Common'
import { DeepRequired } from '../../interface/Common'
import { EventBus } from '../event/eventbus/EventBus'
import { EventBusMap } from '../../interface/EventBus'
import {
  getFirstLineIndentElement,
  getIsBlockElement,
  getIsEmbedTable,
  getIsShapeInFlow
} from '../../utils/element'

function isPointInRotatedRect(
  x: number,
  y: number,
  left: number,
  top: number,
  width: number,
  height: number,
  rotation: number
): boolean {
  const radian = (rotation * Math.PI) / 180
  const cos = Math.cos(radian)
  const sin = Math.sin(radian)
  const offsetX = x - left - width / 2
  const offsetY = y - top - height / 2
  const localX = offsetX * cos + offsetY * sin
  const localY = -offsetX * sin + offsetY * cos
  return Math.abs(localX) <= width / 2 && Math.abs(localY) <= height / 2
}

// 单页新增位置信息的缓存切片
interface IPagePositionCache {
  positionList: IElementPosition[]
  floatPositionList: IFloatPosition[]
  tablePagingPositionList: IElementPosition[]
  // 行对象会被增量排版原地修正索引，必须额外保存上一轮数值
  rowList: IRow[]
  rowStartIndexList: number[]
  startRowIndex: number
  startX: number
  startY: number
  innerWidth: number
}

export class Position {
  private cursorPosition: IElementPosition | null
  private positionContext: IPositionContext
  private positionList: IElementPosition[]
  // 表格跨页片段位置列表（含全部片段；主列表仅保留首片段以维持下标对齐）
  private tablePagingPositionList: IElementPosition[]
  // 片段位置按页索引（命中与片段查找只扫当前页，避免全表线性扫描）
  private tablePagingPositionMap: Map<number, IElementPosition[]>
  private floatPositionList: IFloatPosition[]
  // 每页新增位置信息的缓存：行级增量计算后首个变动页之前的页可直接复用
  private pagePositionCacheList: IPagePositionCache[]

  private draw: Draw
  private eventBus: EventBus<EventBusMap>
  private options: DeepRequired<IEditorOption>
  private bidiResolver: BidiResolver | null = null

  constructor(draw: Draw) {
    this.positionList = []
    this.tablePagingPositionList = []
    this.tablePagingPositionMap = new Map()
    this.floatPositionList = []
    this.pagePositionCacheList = []
    this.cursorPosition = null
    this.positionContext = {
      isTable: false,
      isControl: false
    }

    this.draw = draw
    this.eventBus = draw.getEventBus()
    this.options = draw.getOptions()
  }

  public getFloatPositionList(): IFloatPosition[] {
    return this.floatPositionList
  }

  public getTablePagingPositionList(): IElementPosition[] {
    return this.tablePagingPositionList
  }

  // 按元素索引与页码查找表格跨页片段位置；
  // 同页存在多个片段（分栏）时按锚点坐标所属片段进一步区分
  public getTableFragmentPosition(
    index: number,
    pageNo: number,
    anchorPosition?: IElementPosition | null
  ): IElementPosition | null {
    const pagePositionList = this.tablePagingPositionMap.get(pageNo)
    if (!pagePositionList?.length) return null
    const fragmentPositionList = pagePositionList.filter(
      position => position.index === index
    )
    if (fragmentPositionList.length <= 1) {
      return fragmentPositionList[0] || null
    }
    if (anchorPosition) {
      const {
        coordinate: { leftTop, rightBottom }
      } = anchorPosition
      const matched = fragmentPositionList.find(position => {
        const {
          leftTop: fragLeftTop,
          rightTop: fragRightTop,
          leftBottom: fragLeftBottom
        } = position.coordinate
        return (
          leftTop[0] >= fragLeftTop[0] &&
          rightBottom[0] <= fragRightTop[0] &&
          leftTop[1] >= fragLeftTop[1] &&
          rightBottom[1] <= fragLeftBottom[1]
        )
      })
      if (matched) return matched
    }
    return fragmentPositionList[0]
  }

  public getTablePositionList(
    sourceElementList: IElement[]
  ): IElementPosition[] {
    return (
      this.getTableTdByContext(sourceElementList, this.positionContext)
        ?.positionList || []
    )
  }

  public getTableTdByContext(
    sourceElementList: IElement[],
    context: IPositionContext
  ) {
    const tablePath = context.tablePath?.length
      ? context.tablePath
      : this._getTablePathByContext(context)
    let elementList = sourceElementList
    let td = null
    for (let p = 0; p < tablePath.length; p++) {
      const { index, trIndex, tdIndex } = tablePath[p]
      td = elementList[index]?.trList?.[trIndex]?.tdList[tdIndex] || null
      if (!td) return null
      elementList = td.value
    }
    return td
  }

  public buildTablePositionContext(
    context: IPositionContext,
    element: IElement,
    trIndex: number,
    tdIndex: number
  ): IPositionContext {
    const tr = element.trList![trIndex]
    const td = tr.tdList[tdIndex]
    const tablePath = context.tablePath?.length
      ? context.tablePath.map((item, itemIndex, tablePath) =>
          itemIndex === tablePath.length - 1
            ? {
                ...item,
                trIndex,
                tdIndex,
                tdId: td.id,
                trId: tr.id,
                tableId: element.id
              }
            : item
        )
      : undefined
    return {
      ...context,
      isTable: true,
      trIndex,
      tdIndex,
      tdId: td.id,
      trId: tr.id,
      tableId: element.id,
      tablePath
    }
  }

  public getTableElementByContext(
    sourceElementList: IElement[],
    context: IPositionContext
  ) {
    const tablePath = context.tablePath?.length
      ? context.tablePath
      : this._getTablePathByContext(context)
    let elementList = sourceElementList
    let tableElement = null
    for (let p = 0; p < tablePath.length; p++) {
      const { index, trIndex, tdIndex } = tablePath[p]
      tableElement = elementList[index] || null
      if (!tableElement) return null
      if (p === tablePath.length - 1) break
      const td = tableElement.trList?.[trIndex]?.tdList[tdIndex]
      if (!td) return null
      elementList = td.value
    }
    return tableElement
  }

  public getTableElementPositionByContext(
    sourceElementList: IElement[],
    sourcePositionList: IElementPosition[],
    context: IPositionContext
  ) {
    const tablePath = context.tablePath?.length
      ? context.tablePath
      : this._getTablePathByContext(context)
    let elementList = sourceElementList
    let positionList = sourcePositionList
    let tablePosition = null
    for (let p = 0; p < tablePath.length; p++) {
      const { index, trIndex, tdIndex } = tablePath[p]
      tablePosition = positionList[index] || null
      const tableElement = elementList[index]
      if (!tablePosition || !tableElement) return null
      if (p === tablePath.length - 1) break
      const td = tableElement.trList?.[trIndex]?.tdList[tdIndex]
      if (!td) return null
      elementList = td.value
      positionList = td.positionList || []
    }
    // 表格跨页拆分渲染时定位到光标所在片段
    if (tablePosition?.tableFragment) {
      const td = this.getTableTdByContext(sourceElementList, context)
      // 单元格可能跨页，优先取光标实际所在位置页码
      const cursorPosition = this.getCursorPosition()
      const isCursorInTd =
        !!td && !!cursorPosition && !!td.positionList?.includes(cursorPosition)
      const tdPageNo = isCursorInTd
        ? cursorPosition!.pageNo
        : td?.positionList?.[0]?.pageNo
      if (tdPageNo !== undefined) {
        const fragmentPosition = this.getTableFragmentPosition(
          tablePosition.index,
          tdPageNo,
          // 同页多栏片段按光标（或单元格首个位置）坐标区分所属片段
          isCursorInTd ? cursorPosition : td?.positionList?.[0]
        )
        if (fragmentPosition) return fragmentPosition
      }
    }
    return tablePosition
  }

  private _getTablePathByContext(
    context: IPositionContext
  ): ITablePositionContext[] {
    const { isTable, index, trIndex, tdIndex, tdId, trId, tableId } = context
    if (
      !isTable ||
      index === undefined ||
      trIndex === undefined ||
      tdIndex === undefined
    ) {
      return []
    }
    return [
      {
        index,
        trIndex,
        tdIndex,
        tdId,
        trId,
        tableId
      }
    ]
  }

  public getPositionList(): IElementPosition[] {
    if (this.positionContext.isTextBox) {
      return this.draw
        .getTextBox()
        .getPositionListByContext(this.positionContext)
    }
    if (this.positionContext.isShape) {
      return this.draw.getShape().getPositionListByContext(this.positionContext)
    }
    if (this.positionContext.isFootnote) {
      return this.draw
        .getFootnote()
        .getPositionListByContext(this.positionContext)
    }
    return this.positionContext.isTable
      ? this.getTablePositionList(this.draw.getOriginalElementList())
      : this.getOriginalPositionList()
  }

  public getMainPositionList(): IElementPosition[] {
    if (this.positionContext.isTextBox) {
      return this.draw
        .getTextBox()
        .getPositionListByContext(this.positionContext)
    }
    if (this.positionContext.isShape) {
      return this.draw.getShape().getPositionListByContext(this.positionContext)
    }
    if (this.positionContext.isFootnote) {
      return this.draw
        .getFootnote()
        .getPositionListByContext(this.positionContext)
    }
    return this.positionContext.isTable
      ? this.getTablePositionList(this.draw.getOriginalMainElementList())
      : this.positionList
  }

  public getOriginalPositionList(): IElementPosition[] {
    const zoneManager = this.draw.getZone()
    // 混排横竖版：页眉/页脚按当前页方向取布局
    const direction = this.draw.getPageDirection(this.draw.getPageNo())
    if (zoneManager.isHeaderActive()) {
      const header = this.draw.getHeader()
      return header.getPositionList(direction)
    }
    if (zoneManager.isFooterActive()) {
      const footer = this.draw.getFooter()
      return footer.getPositionList(direction)
    }
    return this.positionList
  }

  public getPositionListByRange(range: IRange): IElementPosition[] {
    const zone = range.zone || EditorZone.MAIN
    const direction = this.draw.getPageDirection(this.draw.getPageNo())
    let sourceElementList = this.draw.getOriginalMainElementList()
    let positionList = this.positionList
    if (zone === EditorZone.HEADER) {
      const header = this.draw.getHeader()
      sourceElementList = header.getElementList()
      positionList = header.getPositionList(direction)
    } else if (zone === EditorZone.FOOTER) {
      const footer = this.draw.getFooter()
      sourceElementList = footer.getElementList()
      positionList = footer.getPositionList(direction)
    }
    if (!range.tableId) return positionList
    // 跨行跨列是单元格选区，不是单元格内文本选区
    if (
      range.startTrIndex !== range.endTrIndex ||
      range.startTdIndex !== range.endTdIndex
    ) {
      return []
    }
    const tablePath = this._findTablePathByRange(sourceElementList, range)
    if (!tablePath) return []
    return (
      this.getTableTdByContext(sourceElementList, {
        isTable: true,
        ...tablePath[tablePath.length - 1],
        tablePath
      })?.positionList || []
    )
  }

  private _findTablePathByRange(
    elementList: IElement[],
    range: IRange,
    parentPath: ITablePositionContext[] = []
  ): ITablePositionContext[] | null {
    for (let index = 0; index < elementList.length; index++) {
      const element = elementList[index]
      if (element.type !== ElementType.TABLE || !element.trList) continue
      if (element.id === range.tableId) {
        const trIndex = range.startTrIndex
        const tdIndex = range.startTdIndex
        if (trIndex === undefined || tdIndex === undefined) return null
        const tr = element.trList[trIndex]
        const td = tr?.tdList[tdIndex]
        if (!tr || !td) return null
        return [
          ...parentPath,
          {
            index,
            trIndex,
            tdIndex,
            tdId: td.id,
            trId: tr.id,
            tableId: element.id
          }
        ]
      }
      for (let trIndex = 0; trIndex < element.trList.length; trIndex++) {
        const tr = element.trList[trIndex]
        for (let tdIndex = 0; tdIndex < tr.tdList.length; tdIndex++) {
          const td = tr.tdList[tdIndex]
          const tablePath = this._findTablePathByRange(td.value, range, [
            ...parentPath,
            {
              index,
              trIndex,
              tdIndex,
              tdId: td.id,
              trId: tr.id,
              tableId: element.id
            }
          ])
          if (tablePath) return tablePath
        }
      }
    }
    return null
  }

  public getOriginalMainPositionList(): IElementPosition[] {
    return this.positionList
  }

  public getSelectionPositionList(): IElementPosition[] | null {
    const { startIndex, endIndex } = this.draw.getRange().getRange()
    if (startIndex === endIndex) return null
    const positionList = this.getPositionList()
    return positionList.slice(startIndex + 1, endIndex + 1)
  }

  public setPositionList(payload: IElementPosition[]) {
    this.positionList = payload
  }

  public setFloatPositionList(payload: IFloatPosition[]) {
    this.floatPositionList = payload
  }

  public getFloatPositionByElement(element: IElement): IFloatPosition | null {
    return (
      this.floatPositionList.find(
        floatPosition => floatPosition.element === element
      ) || null
    )
  }

  public getFloatPositionCoordinate(floatPosition: IFloatPosition): {
    x: number
    y: number
  } {
    const { scale } = this.options
    const imgFloatPosition = floatPosition.element.imgFloatPosition!
    let x = imgFloatPosition.x * scale
    let y = imgFloatPosition.y * scale
    const { index, isTable, zone } = floatPosition
    if (isTable && index !== undefined) {
      let positionList: IElementPosition[]
      let tableElement: IElement | undefined
      const zoneDirection = this.draw.getPageDirection(
        floatPosition.pageNo ?? this.draw.getPageNo()
      )
      if (zone === EditorZone.HEADER) {
        const header = this.draw.getHeader()
        positionList = header.getPositionList(zoneDirection)
        tableElement = header.getElementList()[index]
      } else if (zone === EditorZone.FOOTER) {
        const footer = this.draw.getFooter()
        positionList = footer.getPositionList(zoneDirection)
        tableElement = footer.getElementList()[index]
      } else {
        positionList = this.positionList
        tableElement = this.draw.getOriginalElementList()[index]
      }
      let tablePosition = positionList[index]
      // 表格跨页时按浮动元素所在页定位片段（同页多栏按所在位置坐标区分）
      if (tablePosition?.tableFragment) {
        tablePosition =
          this.getTableFragmentPosition(
            index,
            floatPosition.pageNo,
            floatPosition.position
          ) || tablePosition
      }
      if (tablePosition) {
        // 浮动元素坐标相对表格可视原点（非独占行表格不贴行顶）
        const [tableX, tableY] = getTableVisualLeftTop(
          tableElement,
          tablePosition
        )
        x += tableX
        y += tableY
      }
    }
    return { x, y }
  }

  public computePageRowPosition(
    payload: IComputePageRowPositionPayload
  ): IComputePageRowPositionResult {
    const {
      positionList,
      rowList,
      pageNo,
      startX,
      startY,
      startRowIndex,
      startIndex,
      innerWidth,
      zone,
      tablePosition
    } = payload
    const {
      scale,
      table: { tdPadding }
    } = this.options
    let x = startX
    let y = startY
    let index = startIndex
    const traceParticle = this.draw.getTraceParticle()
    const columnLayout = this.draw.getColumnLayout()
    let prevColumnIndex: number | undefined = undefined
    for (let i = 0; i < rowList.length; i++) {
      const curRow = rowList[i]
      // 分栏内栏切换：y 重置到栏顶
      if (
        prevColumnIndex !== undefined &&
        curRow.columnIndex !== undefined &&
        curRow.columnIndex > 0 &&
        curRow.columnIndex !== prevColumnIndex
      ) {
        y = startY
      }
      prevColumnIndex = curRow.columnIndex
      // 分栏偏移与有效宽度
      const inColumn =
        columnLayout &&
        curRow.columnIndex !== undefined &&
        curRow.columnIndex >= 0
      const columnOffset =
        inColumn && columnLayout
          ? columnLayout.offsets[curRow.columnIndex!] || 0
          : 0
      const effectiveInnerWidth =
        inColumn && columnLayout ? columnLayout.width : innerWidth
      x += columnOffset
      let rowOffsetX = curRow.offsetX || 0
      // 行存在环绕的可能性均不设置行布局
      if (!curRow.isSurround) {
        // 计算行偏移量（行居中、居右）
        // 右缩进与换行扣减取同一值（行首元素的段落右缩进），对齐时计入行占位宽度
        const indentRightElement = getFirstLineIndentElement(
          curRow.elementList,
          0
        )
        const offsetRight =
          (indentRightElement?.indentRight || 0) * this.options.scale
        const curRowWidth = curRow.width + (curRow.offsetX || 0) + offsetRight
        const isRightAlign =
          curRow.rowFlex === RowFlex.RIGHT ||
          (curRow.rowFlex === RowFlex.START &&
            curRow.direction === TextDirection.RTL) ||
          (curRow.rowFlex === RowFlex.END &&
            curRow.direction !== TextDirection.RTL) ||
          (!curRow.rowFlex && curRow.direction === TextDirection.RTL)
        if (curRow.rowFlex === RowFlex.CENTER) {
          x += (effectiveInnerWidth - curRowWidth) / 2
        } else if (isRightAlign) {
          x += effectiveInnerWidth - curRowWidth
          // RTL 右对齐已在可用宽度中预留列表/缩进空间
          if (curRow.direction === TextDirection.RTL) rowOffsetX = 0
        }
      }
      // 当前行X/Y轴偏移量
      x += rowOffsetX
      y += curRow.offsetY || 0
      // 默认 LTR 行不创建 BiDi 结果；方向行仅派生视觉坐标，逻辑下标不变
      const bidiResult = curRow.direction
        ? (this.bidiResolver ??= new BidiResolver()).resolve(
            curRow.elementList,
            curRow.direction
          )
        : null
      const visualXList = bidiResult
        ? new Array<number>(curRow.elementList.length)
        : null
      if (bidiResult && visualXList) {
        let visualX = x
        for (const visualIndex of bidiResult.visualIndexes) {
          const visualElement = curRow.elementList[visualIndex]
          visualXList[visualIndex] = visualX
          visualX +=
            (visualElement.left || 0) +
            (visualElement.translateX || 0) * scale +
            visualElement.metrics.width
        }
      }
      for (let j = 0; j < curRow.elementList.length; j++) {
        const element = curRow.elementList[j]
        // 表格跨页片段行：同一数据元素对应多个视觉片段（跨页/跨栏），
        // 索引以行起始数据索引为基准，避免同页多片段时后续元素索引整体错位
        if (curRow.tableFragment) {
          index = curRow.startIndex + j
        }
        const metrics = element.metrics
        const offsetY =
          !element.hide &&
          !traceParticle.isTraceHidden(element) &&
          ((element.imgDisplay !== ImageDisplay.INLINE &&
            element.type === ElementType.IMAGE) ||
            element.type === ElementType.LATEX ||
            // 嵌入型形状与普通行内图片同款偏移
            (getIsShapeInFlow(element) &&
              element.shapeDisplay !== ImageDisplay.INLINE))
            ? curRow.ascent - metrics.height
            : curRow.ascent
        if (visualXList) x = visualXList[j]
        // 偏移量（内部计算使用）
        if (element.left) {
          x += element.left
        }
        // 偏移量（外部传入）
        if (element.translateX) {
          x += element.translateX * scale
        }
        const positionItem: IElementPosition = {
          pageNo,
          index,
          value: element.value,
          rowIndex: startRowIndex + i,
          // 表格单元格内行号为绝对序号（拆分窗口的续排位置与原窗口位置不冲突）；
          // 正文保持页内行号（页首行查找依赖 rowNo === 0）
          rowNo: payload.isTable ? startRowIndex + i : i,
          metrics,
          left: element.left || 0,
          ascent: offsetY,
          lineHeight: curRow.height,
          isFirstLetter: j === 0,
          isLastLetter: j === curRow.elementList.length - 1,
          ...(bidiResult ? { bidiLevel: bidiResult.levels[j] } : {}),
          columnIndex: curRow.columnIndex,
          coordinate: {
            leftTop: [x, y],
            leftBottom: [x, y + curRow.height],
            rightTop: [x + metrics.width, y],
            rightBottom: [x + metrics.width, y + curRow.height]
          }
        }
        // 缓存浮动元素信息
        if (
          element.imgDisplay === ImageDisplay.SURROUND ||
          element.imgDisplay === ImageDisplay.FLOAT_TOP ||
          element.imgDisplay === ImageDisplay.FLOAT_BOTTOM
        ) {
          // 浮动元素使用上一位置信息
          const prePosition = positionList[positionList.length - 1]
          if (prePosition) {
            positionItem.metrics = prePosition.metrics
            positionItem.coordinate = prePosition.coordinate
          }
          // 兼容浮动元素初始坐标为空的情况-默认使用左上坐标
          if (!element.imgFloatPosition) {
            // 表格内坐标相对表格可视原点（非独占行表格不贴行顶）
            const tableLeftTop =
              payload.tableElement && tablePosition
                ? getTableVisualLeftTop(payload.tableElement, tablePosition)
                : undefined
            element.imgFloatPosition = {
              x: tableLeftTop ? x - tableLeftTop[0] : x,
              y: tableLeftTop ? y - tableLeftTop[1] : y,
              pageNo
            }
          }
          this.floatPositionList.push({
            pageNo,
            element,
            position: positionItem,
            isTable: payload.isTable,
            index: payload.index,
            tdIndex: payload.tdIndex,
            trIndex: payload.trIndex,
            tdValueIndex: index,
            zone
          })
        }
        // 文本框和浮动形状锚点不占版面，沿用上一位置信息
        if (
          element.type === ElementType.TEXT_BOX ||
          (element.type === ElementType.SHAPE && !getIsShapeInFlow(element))
        ) {
          const prePosition = positionList[positionList.length - 1]
          if (prePosition) {
            positionItem.metrics = prePosition.metrics
            positionItem.coordinate = prePosition.coordinate
          }
        }
        // 表格跨页片段：首个非续排片段位置入主列表（保持与元素列表一一对应），
        // 所有片段入侧边列表；元素索引始终递增
        // （非独占行表格的片段行可携带同行文字，仅表格元素使用片段位置）
        const tableFragment = curRow.tableFragment
        if (tableFragment && element.type === ElementType.TABLE) {
          positionItem.tableFragment = tableFragment
          curRow.fragmentPosition = positionItem
          this.tablePagingPositionList.push(positionItem)
          // 按页索引
          const pagePositionList = this.tablePagingPositionMap.get(pageNo) || []
          pagePositionList.push(positionItem)
          this.tablePagingPositionMap.set(pageNo, pagePositionList)
          if (
            tableFragment.startTrIndex === 0 &&
            !tableFragment.startSplitTrOffset
          ) {
            positionList.push(positionItem)
          }
        } else {
          positionList.push(positionItem)
        }
        index++
        // 表格可视原点：独占行表格贴行顶，非独占行表格按行内盒子垂直对齐后的度量定位
        //（可视偏移相对行顶，已含行基线，不可再叠加 offsetY）
        const tableX = x
        const tableY = getIsEmbedTable(element)
          ? y + getTableTopOffset(element, positionItem)
          : y + offsetY
        x += metrics.width
        // 计算表格内元素位置
        if (
          element.type === ElementType.TABLE &&
          !element.hide &&
          (!element.area?.hide || this.draw.isAreaHideDisabled()) &&
          !traceParticle.isTraceHidden(element)
        ) {
          const tdPaddingWidth = tdPadding[1] + tdPadding[3]
          // 遍历片段范围行与进位合并单元格，按窗口计算位置（跨页按页累积）
          const fragmentTdList = tableFragment
            ? this.draw
                .getTableParticle()
                .getFragmentTdList(element, tableFragment)
            : element.trList!.flatMap(tr => tr.tdList)
          for (const td of fragmentTdList) {
            let isSplitWindow = false
            let isContinuation = false
            let windowStart = 0
            let windowEnd = td.height!
            if (tableFragment) {
              ;[windowStart, windowEnd] = this.draw
                .getTableParticle()
                .getTdWindowInFragment(td, element, tableFragment)
              if (windowEnd <= windowStart) continue
              isSplitWindow = windowStart > EPSILON || windowEnd < td.height!
              isContinuation = windowStart > EPSILON
            }
            // 拆分窗口：本片段仅计算窗口内的内容行位置
            let rowList = td.rowList!
            let startIndex = 0
            let startRowIndex = 0
            if (isSplitWindow) {
              const visible = this.draw
                .getTableParticle()
                .getTdVisibleRowListByWindow(td, windowStart, windowEnd)
              rowList = visible.rowList
              startIndex = visible.startIndex
              startRowIndex = visible.startRowIndex
            }
            // 续排片段追加位置而非清空（同一单元格跨页累积）
            if (!isContinuation) {
              td.positionList = []
            }
            const tdPositionList = td.positionList!
            // 片段内单元格内容纵坐标偏移（窗口顶部在片段内的位置）
            const drawnOffsetY = tableFragment
              ? this.draw
                  .getTableParticle()
                  .getTdWindowOffsetY(windowStart, tableFragment)
              : 0
            this.computePageRowPosition({
              positionList: tdPositionList,
              rowList,
              pageNo,
              startRowIndex,
              startIndex,
              startX: (td.x! + tdPadding[3]) * scale + tableX,
              startY: (td.y! + tdPadding[0]) * scale + tableY + drawnOffsetY,
              innerWidth: (td.width! - tdPaddingWidth) * scale,
              isTable: true,
              index: index - 1,
              tdIndex: td.tdIndex!,
              trIndex: td.rowIndex!,
              zone,
              tableElement: element,
              tablePosition: positionItem
            })
            // 垂直对齐方式（拆分窗口单元格按顶端对齐）
            if (!isSplitWindow) {
              this._offsetTdPositionByVerticalAlign(td, tdPositionList)
            }
          }
          // 续页回显表头：仅用于绘制的一次性位置，不参与命中
          if (tableFragment?.repeatTrIndexes?.length) {
            curRow.repeatTdPositionList = []
            let repeatAccHeight = 0
            for (const trIndex of tableFragment.repeatTrIndexes) {
              const tr = element.trList![trIndex]
              for (let d = 0; d < tr.tdList.length; d++) {
                const td = tr.tdList[d]
                const positionList: IElementPosition[] = []
                this.computePageRowPosition({
                  positionList,
                  rowList: td.rowList!,
                  pageNo,
                  startRowIndex: 0,
                  startIndex: 0,
                  startX: (td.x! + tdPadding[3]) * scale + tableX,
                  startY: (repeatAccHeight + tdPadding[0]) * scale + tableY,
                  innerWidth: (td.width! - tdPaddingWidth) * scale,
                  isTable: true,
                  index: index - 1,
                  tdIndex: d,
                  trIndex,
                  zone,
                  tableElement: element,
                  tablePosition: positionItem
                })
                this._offsetTdPositionByVerticalAlign(td, positionList)
                curRow.repeatTdPositionList.push({ td, positionList })
              }
              repeatAccHeight += tr.height!
            }
          }
        }
      }
      x = startX
      y += curRow.height
    }
    return { x, y, index }
  }

  // 单元格内容按垂直对齐方式偏移位置
  private _offsetTdPositionByVerticalAlign(
    td: ITd,
    positionList: IElementPosition[]
  ) {
    if (
      td.verticalAlign !== VerticalAlign.MIDDLE &&
      td.verticalAlign !== VerticalAlign.BOTTOM
    ) {
      return
    }
    const {
      scale,
      table: { tdPadding }
    } = this.options
    const tdPaddingHeight = tdPadding[0] + tdPadding[2]
    const rowsHeight = td.rowList!.reduce((pre, cur) => pre + cur.height, 0)
    const blankHeight = (td.height! - tdPaddingHeight) * scale - rowsHeight
    const offsetHeight =
      td.verticalAlign === VerticalAlign.MIDDLE ? blankHeight / 2 : blankHeight
    if (Math.floor(offsetHeight) > EPSILON) {
      positionList.forEach(tdPosition => {
        const {
          coordinate: { leftTop, leftBottom, rightBottom, rightTop }
        } = tdPosition
        leftTop[1] += offsetHeight
        leftBottom[1] += offsetHeight
        rightBottom[1] += offsetHeight
        rightTop[1] += offsetHeight
      })
    }
  }

  public computePositionList(payload?: IComputePositionListPayload) {
    // 按每页行计算（混排横竖版时每页宽度/边距可能不同，按页取值）
    const pageRowList = this.draw.getPageRowList()
    const fromPageNo = payload?.fromPageNo ?? 0
    const cache = this.pagePositionCacheList
    const isResume =
      fromPageNo > 0 &&
      cache.length >= fromPageNo &&
      pageRowList.length > fromPageNo
    if (isResume) {
      const keptCache = cache.slice(0, fromPageNo)
      this.positionList = keptCache.flatMap(c => c.positionList)
      // 页眉页脚浮动信息已在本次渲染重新追加（当前列表前部），正文按页恢复
      this.floatPositionList = [
        ...this.floatPositionList,
        ...keptCache.flatMap(c => c.floatPositionList)
      ]
      this.tablePagingPositionList = keptCache.flatMap(
        c => c.tablePagingPositionList
      )
      for (const key of [...this.tablePagingPositionMap.keys()]) {
        if (key >= fromPageNo) {
          this.tablePagingPositionMap.delete(key)
        }
      }
      this.pagePositionCacheList = keptCache
    } else {
      this.positionList = []
      this.tablePagingPositionList = []
      this.tablePagingPositionMap.clear()
      this.pagePositionCacheList = []
    }
    const startPageNo = isResume ? fromPageNo : 0
    const header = this.draw.getHeader()
    let startRowIndex = 0
    for (let i = 0; i < startPageNo; i++) {
      startRowIndex += pageRowList[i]?.length || 0
    }
    for (let i = startPageNo; i < pageRowList.length; i++) {
      const rowList = pageRowList[i] || []
      const previousCache = cache[i]
      const { margins, innerWidth } = this.draw.getPageSize(i)
      const startX = margins[3]
      const startY = margins[0] + header.getExtraHeight(i)
      if (
        payload?.isReuseUnchangedPages &&
        previousCache &&
        this._isPagePositionReusable(
          previousCache,
          rowList,
          startX,
          startY,
          innerWidth
        )
      ) {
        this._reusePagePosition(previousCache, rowList, startRowIndex, i)
        this.pagePositionCacheList.push({
          positionList: previousCache.positionList,
          floatPositionList: previousCache.floatPositionList,
          tablePagingPositionList: previousCache.tablePagingPositionList,
          rowList: rowList.slice(),
          rowStartIndexList: rowList.map(row => row.startIndex),
          startRowIndex,
          startX,
          startY,
          innerWidth
        })
        startRowIndex += rowList.length
        continue
      }
      const markPosition = this.positionList.length
      const markFloat = this.floatPositionList.length
      const markTablePaging = this.tablePagingPositionList.length
      if (rowList.length) {
        this.computePageRowPosition({
          positionList: this.positionList,
          rowList,
          pageNo: i,
          startRowIndex,
          startIndex: rowList[0].startIndex,
          startX,
          startY,
          innerWidth
        })
      }
      this.pagePositionCacheList.push({
        positionList: this.positionList.slice(markPosition),
        floatPositionList: this.floatPositionList.slice(markFloat),
        tablePagingPositionList:
          this.tablePagingPositionList.slice(markTablePaging),
        rowList: rowList.slice(),
        rowStartIndexList: rowList.map(row => row.startIndex),
        startRowIndex,
        startX,
        startY,
        innerWidth
      })
      startRowIndex += rowList.length
    }
  }

  private _isPagePositionReusable(
    cache: IPagePositionCache,
    rowList: IRow[],
    startX: number,
    startY: number,
    innerWidth: number
  ): boolean {
    if (
      cache.rowList.length !== rowList.length ||
      cache.startX !== startX ||
      cache.startY !== startY ||
      cache.innerWidth !== innerWidth
    ) {
      return false
    }
    let elementCount = 0
    for (let i = 0; i < rowList.length; i++) {
      const row = rowList[i]
      // 跨页表格的片段位置依赖前页续排状态，不参与单页独立复用
      if (cache.rowList[i] !== row || row.tableFragment) return false
      elementCount += row.elementList.length
    }
    return cache.positionList.length === elementCount
  }

  private _reusePagePosition(
    cache: IPagePositionCache,
    rowList: IRow[],
    startRowIndex: number,
    pageNo: number
  ): void {
    const rowIndexDelta = startRowIndex - cache.startRowIndex
    let positionIndex = 0
    for (let r = 0; r < rowList.length; r++) {
      const row = rowList[r]
      const elementIndexDelta = row.startIndex - cache.rowStartIndexList[r]
      for (let e = 0; e < row.elementList.length; e++) {
        const position = cache.positionList[positionIndex++]
        position.index += elementIndexDelta
        position.rowIndex += rowIndexDelta
      }
    }
    for (const position of cache.positionList) {
      this.positionList.push(position)
    }
    for (const floatPosition of cache.floatPositionList) {
      this.floatPositionList.push(floatPosition)
    }
    for (const position of cache.tablePagingPositionList) {
      this.tablePagingPositionList.push(position)
    }
    this.tablePagingPositionMap.set(pageNo, cache.tablePagingPositionList)
  }

  public computeRowPosition(
    payload: IComputeRowPositionPayload
  ): IElementPosition[] {
    const { row, innerWidth } = payload
    const positionList: IElementPosition[] = []
    this.computePageRowPosition({
      positionList,
      innerWidth,
      rowList: [deepClone(row)],
      pageNo: 0,
      startX: 0,
      startY: 0,
      startIndex: 0,
      startRowIndex: 0
    })
    return positionList
  }

  public setCursorPosition(position: IElementPosition | null) {
    this.cursorPosition = position
  }

  public getCursorPosition(): IElementPosition | null {
    return this.cursorPosition
  }

  public getPositionContext(): IPositionContext {
    return this.positionContext
  }

  public setPositionContext(payload: IPositionContext) {
    this.eventBus.emit('positionContextChange', {
      value: payload,
      oldValue: this.positionContext
    })
    this.positionContext = payload
  }

  // 根据 x 坐标推断点击位置所属的分栏索引；无分栏布局时返回 undefined
  private _getColumnIndexByX(x: number): number | undefined {
    const layout = this.draw.getColumnLayout()
    if (!layout) return
    const startX = this.draw.getMargins()[3]
    const xRel = x - startX
    // 栏范围 [colStart, nextColStart)，gap 算入左侧栏，避免点击栏间空白时误判
    for (let i = 0; i < layout.count; i++) {
      const colStart = layout.offsets[i]
      const colEnd =
        i < layout.count - 1 ? layout.offsets[i + 1] : colStart + layout.width
      if (xRel >= colStart && xRel < colEnd) {
        return i
      }
    }
    // 超出最后一栏右边界时按最后一栏处理
    return layout.count - 1
  }

  // 表格被命中时下钻查找单元格内位置（未命中单元格返回 null）
  private _getTableChildPositionByXY(payload: {
    x: number
    y: number
    pageNo: number
    element: IElement
    index: number
    tablePosition: IElementPosition
  }): ICurrentPosition | null {
    const { x, y, pageNo, element, index, tablePosition } = payload
    const { scale } = this.options
    const fragment = tablePosition.tableFragment
    // 片段内仅枚举范围行与进位合并单元格，避免全表扫描
    const tdList = fragment
      ? this.draw.getTableParticle().getFragmentTdList(element, fragment)
      : element.trList!.flatMap(tr => tr.tdList)
    for (const td of tdList) {
      const t = td.rowIndex!
      const d = td.tdIndex!
      const tr = element.trList![t]
      // 片段内按可见窗口过滤：拆分/进位窗口外的区域不参与命中
      if (fragment) {
        const [windowStart, windowEnd] = this.draw
          .getTableParticle()
          .getTdWindowInFragment(td, element, fragment)
        if (windowEnd <= windowStart) continue
        const tdTop =
          tablePosition.coordinate.leftTop[1] +
          getTableTopOffset(element, tablePosition) +
          td.y! * scale +
          this.draw.getTableParticle().getTdWindowOffsetY(windowStart, fragment)
        const tdBottom = tdTop + (windowEnd - windowStart) * scale
        if (y < tdTop || y > tdBottom) continue
      }
      const childPosition = this.getPositionByXY({
        x,
        y,
        td,
        pageNo,
        tableElement: element,
        tablePosition,
        isTable: true,
        elementList: td.value,
        positionList: td.positionList
      })
      if (~childPosition.index) {
        const {
          index: childPositionIndex,
          isTable: isNestedTable,
          hitLineStartIndex,
          tablePath = []
        } = childPosition
        const tablePathItem = {
          index,
          trIndex: t,
          tdIndex: d,
          tdId: td.id,
          trId: tr.id,
          tableId: element.id
        }
        if (isNestedTable) {
          return {
            ...childPosition,
            index,
            tablePath: [tablePathItem, ...tablePath],
            hitLineStartIndex
          }
        }
        const tdValueElement = td.value[childPositionIndex]
        return {
          index,
          isCheckbox:
            childPosition.isCheckbox ||
            tdValueElement.type === ElementType.CHECKBOX ||
            tdValueElement.controlComponent === ControlComponent.CHECKBOX,
          isRadio:
            tdValueElement.type === ElementType.RADIO ||
            tdValueElement.controlComponent === ControlComponent.RADIO,
          isControl: !!tdValueElement.controlId,
          isImage: childPosition.isImage,
          isDirectHit: childPosition.isDirectHit,
          isTable: true,
          tdIndex: d,
          trIndex: t,
          tdValueIndex: childPositionIndex,
          tdId: td.id,
          trId: tr.id,
          tableId: element.id,
          tablePath: [tablePathItem],
          hitLineStartIndex,
          bidiAffinity: childPosition.bidiAffinity
        }
      }
    }
    return null
  }

  // 脚注正文有独立的数据下标，但位置上下文始终锚定正文引用元素
  private _getFootnotePositionByXY(
    x: number,
    y: number,
    pageNo: number
  ): ICurrentPosition | null {
    const layoutList = this.draw.getFootnote().getPageLayoutList(pageNo)
    if (!layoutList.length) return null
    const { margins, innerWidth } = this.draw.getPageSize(pageNo)
    for (const layout of layoutList) {
      const positionList = layout.positionList
      if (!positionList.length) continue
      const firstPosition = positionList[0]
      const lastPosition = positionList[positionList.length - 1]
      const firstOffsetY = layout.rowList[firstPosition.rowIndex]?.offsetY || 0
      if (
        x < margins[3] ||
        x > margins[3] + innerWidth ||
        y < firstPosition.coordinate.leftTop[1] - firstOffsetY ||
        y > lastPosition.coordinate.leftBottom[1]
      ) {
        continue
      }
      const createPosition = (
        footnoteValueIndex: number,
        hitLineStartIndex?: number,
        bidiAffinity?: BidiCaretAffinity
      ): ICurrentPosition => ({
        index: layout.referenceIndex,
        isFootnote: true,
        footnoteId: layout.id,
        footnoteValueIndex,
        isDirectHit: true,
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
        if (
          leftTop[0] - left <= x &&
          rightTop[0] >= x &&
          leftTop[1] <= y &&
          leftBottom[1] >= y
        ) {
          const element = layout.element.valueList?.[index]
          if (!element) continue
          let footnoteValueIndex = index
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
              footnoteValueIndex = Math.max(index - 1, 0)
              if (isFirstLetter && index > 0) {
                hitLineStartIndex = index
              }
            }
          }
          return createPosition(
            footnoteValueIndex,
            hitLineStartIndex,
            bidiAffinity
          )
        }
      }
      // 点击行尾或行首空白时，命中当前可见行而不是正文最后一行
      const lastLetterList = positionList.filter(
        position => position.isLastLetter
      )
      for (const lastLetter of lastLetterList) {
        const { index, rowIndex, coordinate } = lastLetter
        const rowOffsetY = layout.rowList[rowIndex]?.offsetY || 0
        if (
          y <= coordinate.leftTop[1] - rowOffsetY ||
          y > coordinate.leftBottom[1]
        ) {
          continue
        }
        const headPosition = positionList.find(
          position => position.rowIndex === rowIndex
        )!
        if (headPosition.bidiLevel !== undefined) {
          const rowPositionList = positionList.filter(
            position => position.rowIndex === rowIndex
          )
          const caret = getNearestBidiCaret(rowPositionList, x)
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
    }
    return null
  }

  public getPositionByXY(payload: IGetPositionByXYPayload): ICurrentPosition {
    const { x, y, isTable } = payload
    let { elementList, positionList } = payload
    if (!elementList) {
      elementList = this.draw.getOriginalElementList()
    }
    if (!positionList) {
      positionList = this.getOriginalPositionList()
    }
    const zoneManager = this.draw.getZone()
    const curPageNo = payload.pageNo ?? this.draw.getPageNo()
    const isMainActive = zoneManager.isMainActive()
    const positionNo = curPageNo
    if (!isTable && isMainActive && !payload.elementList) {
      const textBoxPosition = this.draw
        .getTextBox()
        .getPositionByXY(x, y, curPageNo)
      if (textBoxPosition) return textBoxPosition
      const shapePosition = this.draw
        .getShape()
        .getPositionByXY(x, y, curPageNo, [ImageDisplay.FLOAT_TOP])
      if (shapePosition) return shapePosition
      const footnotePosition = this._getFootnotePositionByXY(x, y, curPageNo)
      if (footnotePosition) return footnotePosition
    }
    // 验证浮于文字上方元素
    if (!isTable) {
      const floatTopPosition = this.getFloatPositionByXY({
        ...payload,
        imgDisplays: [ImageDisplay.FLOAT_TOP, ImageDisplay.SURROUND]
      })
      if (floatTopPosition) return floatTopPosition
    }
    // 验证行内形状：点击选中形状对象而非落光标
    if (!isTable && isMainActive && !payload.elementList) {
      const flowShapePosition = this.draw
        .getShape()
        .getPositionByXY(x, y, curPageNo, [
          ImageDisplay.BLOCK,
          ImageDisplay.INLINE
        ])
      if (flowShapePosition) return flowShapePosition
    }
    // 普通元素
    for (let j = 0; j < positionList.length; j++) {
      const {
        index,
        pageNo,
        left,
        ascent,
        isFirstLetter,
        coordinate: { leftTop, rightTop, leftBottom }
      } = positionList[j]
      // 页眉/页脚的 positionList 跨页共享，坐标是页内的，按坐标命中即可
      if (isMainActive) {
        if (positionNo !== pageNo) continue
        if (pageNo > positionNo) break
      }
      const element = elementList[j]
      let isHit =
        leftTop[0] - left <= x &&
        rightTop[0] >= x &&
        leftTop[1] <= y &&
        leftBottom[1] >= y
      if (element.type === ElementType.IMAGE && element.imgRotation) {
        const { scale } = this.options
        const width = element.width! * scale
        const height = element.height! * scale
        const rotatedSize = getRotatedRectSize(
          width,
          height,
          element.imgRotation
        )
        isHit = isPointInRotatedRect(
          x,
          y,
          leftTop[0] - left + (rotatedSize.width - width) / 2,
          leftTop[1] + ascent + (rotatedSize.height - height) / 2,
          width,
          height,
          element.imgRotation
        )
      }
      // 命中元素
      if (isHit) {
        let curPositionIndex = j
        // 表格被命中
        if (element.type === ElementType.TABLE) {
          const tableChildPosition = this._getTableChildPositionByXY({
            x,
            y,
            pageNo: curPageNo,
            element,
            index,
            tablePosition: positionList[j]
          })
          if (tableChildPosition) return tableChildPosition
        }
        // 图片区域均为命中（控件占位图片按文本占位处理，不进入图片交互）
        if (
          element.type === ElementType.IMAGE ||
          element.type === ElementType.LATEX
        ) {
          const isControlPlaceholder =
            element.controlComponent === ControlComponent.PLACEHOLDER
          return {
            index: curPositionIndex,
            isDirectHit: true,
            isControl: isControlPlaceholder,
            isImage: !isControlPlaceholder
          }
        }
        if (
          element.type === ElementType.CHECKBOX ||
          element.controlComponent === ControlComponent.CHECKBOX
        ) {
          return {
            index: curPositionIndex,
            isDirectHit: true,
            isCheckbox: true
          }
        }
        // 标签元素检测
        if (element.type === ElementType.LABEL) {
          return {
            index: curPositionIndex,
            isDirectHit: true,
            isLabel: true
          }
        }
        if (
          element.type === ElementType.TAB &&
          element.listStyle === ListStyle.CHECKBOX
        ) {
          // 向前找checkbox元素
          let index = curPositionIndex - 1
          while (index > 0) {
            const element = elementList[index]
            if (
              element.value === ZERO &&
              element.listStyle === ListStyle.CHECKBOX
            ) {
              break
            }
            index--
          }
          return {
            index,
            isDirectHit: true,
            isCheckbox: true
          }
        }
        if (
          element.type === ElementType.RADIO ||
          element.controlComponent === ControlComponent.RADIO
        ) {
          return {
            index: curPositionIndex,
            isDirectHit: true,
            isRadio: true
          }
        }
        let hitLineStartIndex: number | undefined
        let bidiAffinity: BidiCaretAffinity | undefined
        // 判断是否在文字中间前后
        if (elementList[index].value !== ZERO) {
          const valueWidth = rightTop[0] - leftTop[0]
          const bidiLevel = positionList[j].bidiLevel
          const isRtl = bidiLevel !== undefined && bidiLevel % 2 === 1
          const isBefore = isRtl
            ? x > leftTop[0] + valueWidth / 2
            : x < leftTop[0] + valueWidth / 2
          if (bidiLevel !== undefined) {
            bidiAffinity = isBefore ? 'before' : 'after'
          }
          if (isBefore) {
            curPositionIndex = j - 1
            if (isFirstLetter) {
              hitLineStartIndex = j
            }
          }
        }
        return {
          isDirectHit: true,
          hitLineStartIndex,
          bidiAffinity,
          index: curPositionIndex,
          isControl: !!element.controlId,
          footnoteId:
            element.type === ElementType.FOOTNOTE
              ? element.footnoteId
              : undefined
        }
      }
    }
    // 表格跨页片段命中（非首片段的位置记录不在主列表中）
    if (!isTable && isMainActive) {
      // 仅遍历当前页的片段位置，避免长文档全表线性扫描
      const pageFragmentPositionList =
        this.tablePagingPositionMap.get(curPageNo) || []
      for (const fragmentPosition of pageFragmentPositionList) {
        const {
          index,
          coordinate: { leftTop, rightTop, leftBottom }
        } = fragmentPosition
        if (
          leftTop[0] <= x &&
          rightTop[0] >= x &&
          leftTop[1] <= y &&
          leftBottom[1] >= y
        ) {
          const element = elementList[index]
          if (element?.type === ElementType.TABLE) {
            const tableChildPosition = this._getTableChildPositionByXY({
              x,
              y,
              pageNo: curPageNo,
              element,
              index,
              tablePosition: fragmentPosition
            })
            if (tableChildPosition) return tableChildPosition
          }
        }
      }
    }
    // 验证衬于文字下方元素
    if (!isTable) {
      const floatBottomPosition = this.getFloatPositionByXY({
        ...payload,
        imgDisplays: [ImageDisplay.FLOAT_BOTTOM]
      })
      if (floatBottomPosition) return floatBottomPosition
      // 衬底形状点文字优先，点空白才命中
      if (isMainActive && !payload.elementList) {
        const floatBottomShapePosition = this.draw
          .getShape()
          .getPositionByXY(x, y, curPageNo, [ImageDisplay.FLOAT_BOTTOM])
        if (floatBottomShapePosition) return floatBottomShapePosition
      }
    }
    // 非命中区域
    let isLastArea = false
    let curPositionIndex = -1
    let hitLineStartIndex: number | undefined
    let bidiAffinity: BidiCaretAffinity | undefined
    // 判断是否在表格内
    if (isTable) {
      const { scale } = this.options
      const { td, tableElement, tablePosition } = payload
      if (td && tablePosition) {
        const { leftTop } = tablePosition.coordinate
        // 跨页片段内 td.y 相对整表，需按片段偏移；
        // 行内拆分续排行之后的行需额外减去续排行已消耗的高度
        const fragment = tablePosition.tableFragment
        let fragmentOffsetY = 0
        if (fragment) {
          const splitExtra =
            fragment.startSplitTrOffset && td.trIndex! > fragment.startTrIndex
              ? fragment.startSplitTrOffset
              : 0
          fragmentOffsetY =
            (fragment.repeatHeight - fragment.skipHeight - splitExtra) * scale
        }
        // 非独占行表格不贴行顶，按表格可视原点计算单元格区域
        const tableOriginY = tableElement
          ? leftTop[1] + getTableTopOffset(tableElement, tablePosition)
          : leftTop[1]
        const tdX = td.x! * scale + leftTop[0]
        const tdY = td.y! * scale + tableOriginY + fragmentOffsetY
        const tdWidth = td.width! * scale
        const tdHeight = td.height! * scale
        if (!(tdX < x && x < tdX + tdWidth && tdY < y && y < tdY + tdHeight)) {
          return {
            index: curPositionIndex
          }
        }
      }
    }
    // 判断所属行是否存在元素
    const matchedLastLetterList = isMainActive
      ? positionList.filter(p => p.isLastLetter && p.pageNo === positionNo)
      : positionList.filter(p => p.isLastLetter)
    // 分栏场景下，只保留与点击栏一致的行，避免误命中同 y 的其他栏
    const clickColumnIndex = this._getColumnIndexByX(x)
    const lastLetterList =
      clickColumnIndex === undefined
        ? matchedLastLetterList
        : matchedLastLetterList.filter(
            p =>
              p.columnIndex === undefined || clickColumnIndex === p.columnIndex
          )
    const zoneRowList = this.draw.getOriginalRowList()
    for (let j = 0; j < lastLetterList.length; j++) {
      const {
        index,
        rowNo,
        rowIndex,
        coordinate: { leftTop, leftBottom }
      } = lastLetterList[j]
      // 段前间距等行偏移区域（行内容上方offsetY空白）归属当前行
      const rowOffsetY = zoneRowList[rowIndex]?.offsetY || 0
      if (y > leftTop[1] - rowOffsetY && y <= leftBottom[1]) {
        const headIndex = isMainActive
          ? positionList.findIndex(
              p => p.pageNo === positionNo && p.rowNo === rowNo
            )
          : positionList.findIndex(p => p.rowNo === rowNo)
        const headElement = elementList[headIndex]
        const headPosition = positionList[headIndex]
        // 是否在头部（点击行内容上方空白视为点击行首）
        const isHitOffsetArea = y <= leftTop[1]
        const headStartX =
          headElement.listStyle === ListStyle.CHECKBOX
            ? this.draw.getMargins()[3]
            : headPosition.coordinate.leftTop[0]
        const nearestCaret =
          headPosition.bidiLevel !== undefined
            ? getNearestBidiCaret(
                positionList.filter(
                  position =>
                    position.pageNo === headPosition.pageNo &&
                    position.rowNo === rowNo
                ),
                x
              )
            : null
        if (nearestCaret) {
          curPositionIndex = nearestCaret.index
          hitLineStartIndex = nearestCaret.hitLineStartIndex
          bidiAffinity = nearestCaret.affinity
        } else if (isHitOffsetArea || x < headStartX) {
          // 头部元素为空元素时无需选中
          if (~headIndex) {
            if (headPosition.value === ZERO) {
              curPositionIndex = headIndex
            } else {
              curPositionIndex = headIndex - 1
              hitLineStartIndex = headIndex
            }
          } else {
            curPositionIndex = index
          }
        } else {
          // 是否是复选框列表
          if (headElement.listStyle === ListStyle.CHECKBOX && x < leftTop[0]) {
            return {
              index: headIndex,
              isDirectHit: true,
              isCheckbox: true
            }
          }
          curPositionIndex = index
        }
        isLastArea = true
        break
      }
    }
    if (!isLastArea) {
      // 页眉页脚正文切换
      if (this.draw.getIsPagingMode()) {
        // 页眉底部距离页面顶部距离
        const header = this.draw.getHeader()
        const headerDisabled = header.isDisabled(curPageNo)
        const headerBottomY = headerDisabled
          ? 0
          : header.getHeaderTop(curPageNo) + header.getHeight(curPageNo)
        // 页脚上部距离页面顶部距离
        const footer = this.draw.getFooter()
        const footerDisabled = footer.isDisabled(curPageNo)
        const { height: pageHeight } = this.draw.getPageSize(curPageNo)
        const footerTopY = footerDisabled
          ? pageHeight
          : pageHeight -
            (footer.getFooterBottom(curPageNo) + footer.getHeight(curPageNo))
        // 判断所属位置是否属于页眉页脚区域
        if (isMainActive) {
          // 页眉：当前位置小于页眉底部位置
          if (!headerDisabled && y < headerBottomY) {
            return {
              index: -1,
              zone: EditorZone.HEADER
            }
          }
          // 页脚：当前位置大于页脚顶部位置
          if (!footerDisabled && y > footerTopY) {
            return {
              index: -1,
              zone: EditorZone.FOOTER
            }
          }
        } else {
          // main区域：当前位置小于页眉底部位置 && 大于页脚顶部位置
          if (y <= footerTopY && y >= headerBottomY) {
            return {
              index: -1,
              zone: EditorZone.MAIN
            }
          }
        }
      }
      // 正文上-循环首行
      const margins = this.draw.getMargins()
      if (y <= margins[0]) {
        for (let p = 0; p < positionList.length; p++) {
          const position = positionList[p]
          if (position.pageNo !== positionNo || position.rowNo !== 0) continue
          const { leftTop, rightTop } = position.coordinate
          // 小于左页边距 || 命中文字 || 首行最后元素
          if (
            x <= margins[3] ||
            (x >= leftTop[0] && x <= rightTop[0]) ||
            positionList[p + 1]?.rowNo !== 0
          ) {
            return {
              index: position.index
            }
          }
        }
      } else {
        // 正文下-循环尾行
        const lastLetter = lastLetterList[lastLetterList.length - 1]
        if (lastLetter) {
          const lastRowNo = lastLetter.rowNo
          for (let p = 0; p < positionList.length; p++) {
            const position = positionList[p]
            if (
              position.pageNo !== positionNo ||
              position.rowNo !== lastRowNo
            ) {
              continue
            }
            const { leftTop, rightTop } = position.coordinate
            // 小于左页边距 || 命中文字 || 尾行最后元素
            if (
              x <= margins[3] ||
              (x >= leftTop[0] && x <= rightTop[0]) ||
              positionList[p + 1]?.rowNo !== lastRowNo
            ) {
              return {
                index: position.index
              }
            }
          }
        }
      }
      // 当前页最后一行
      return {
        index:
          lastLetterList[lastLetterList.length - 1]?.index ||
          positionList.length - 1
      }
    }
    return {
      hitLineStartIndex,
      bidiAffinity,
      index: curPositionIndex,
      isControl: !!elementList[curPositionIndex]?.controlId
    }
  }

  public getFloatPositionByXY(
    payload: IGetFloatPositionByXYPayload
  ): ICurrentPosition | void {
    const { x, y } = payload
    const currentPageNo = payload.pageNo ?? this.draw.getPageNo()
    const currentZone = this.draw.getZone().getZone()
    const { scale } = this.options
    for (let f = 0; f < this.floatPositionList.length; f++) {
      const {
        position,
        element,
        isTable,
        index,
        trIndex,
        tdIndex,
        tdValueIndex,
        zone: floatElementZone,
        pageNo
      } = this.floatPositionList[f]
      if (
        currentPageNo === pageNo &&
        element.type === ElementType.IMAGE &&
        element.imgDisplay &&
        payload.imgDisplays.includes(element.imgDisplay) &&
        (!floatElementZone || floatElementZone === currentZone)
      ) {
        const { x: imgFloatPositionX, y: imgFloatPositionY } =
          this.getFloatPositionCoordinate(this.floatPositionList[f])
        const elementWidth = element.width! * scale
        const elementHeight = element.height! * scale
        if (
          isPointInRotatedRect(
            x,
            y,
            imgFloatPositionX,
            imgFloatPositionY,
            elementWidth,
            elementHeight,
            element.imgRotation || 0
          )
        ) {
          const isControlPlaceholder =
            element.controlComponent === ControlComponent.PLACEHOLDER
          if (isTable) {
            return {
              index: index!,
              isDirectHit: true,
              isControl: isControlPlaceholder,
              isImage: !isControlPlaceholder,
              isTable,
              trIndex,
              tdIndex,
              tdValueIndex,
              tdId: element.tdId,
              trId: element.trId,
              tableId: element.tableId
            }
          }
          return {
            index: position.index,
            isDirectHit: true,
            isControl: isControlPlaceholder,
            isImage: !isControlPlaceholder
          }
        }
      }
    }
  }

  public adjustPositionContext(
    payload: IGetPositionByXYPayload
  ): ICurrentPosition | null {
    const positionResult = this.getPositionByXY(payload)
    if (!~positionResult.index) return null
    // 移动控件内光标
    if (
      positionResult.isControl &&
      !positionResult.isFootnote &&
      !positionResult.isTextBox &&
      this.draw.getMode() !== EditorMode.READONLY
    ) {
      const { index, isTable, trIndex, tdIndex, tdValueIndex } = positionResult
      const control = this.draw.getControl()
      const { newIndex } = control.moveCursor({
        index,
        isTable,
        trIndex,
        tdIndex,
        tdValueIndex
      })
      if (isTable) {
        positionResult.tdValueIndex = newIndex
      } else {
        positionResult.index = newIndex
      }
    }
    const {
      index,
      isCheckbox,
      isRadio,
      isControl,
      isImage,
      isLabel,
      isDirectHit,
      isTable,
      isFootnote,
      footnoteId,
      isTextBox,
      isTextBoxObject,
      isShape,
      isShapeObject,
      trIndex,
      tdIndex,
      tdId,
      trId,
      tableId,
      tablePath
    } = positionResult
    // 设置位置上下文
    this.setPositionContext({
      isTable: isTable || false,
      isFootnote: isFootnote || false,
      footnoteId,
      isTextBox: isTextBox || false,
      isTextBoxObject: isTextBoxObject || false,
      isShape: isShape || false,
      isShapeObject: isShapeObject || false,
      isCheckbox: isCheckbox || false,
      isRadio: isRadio || false,
      isControl: isControl || false,
      isImage: isImage || false,
      isLabel: isLabel || false,
      isDirectHit: isDirectHit || false,
      index,
      trIndex,
      tdIndex,
      tdId,
      trId,
      tableId,
      tablePath
    })
    return positionResult
  }

  public setSurroundPosition(payload: ISetSurroundPositionPayload) {
    const { scale } = this.options
    const {
      pageNo,
      row,
      rowElement,
      rowElementRect,
      surroundElementList,
      availableWidth
    } = payload
    let x = rowElementRect.x
    let rowIncreaseWidth = 0
    // 表格不参与环绕避让（非独占行表格不再是块元素，需显式排除）
    if (
      surroundElementList.length &&
      rowElement.type !== ElementType.TABLE &&
      !getIsBlockElement(rowElement) &&
      !rowElement.control?.minWidth
    ) {
      for (let s = 0; s < surroundElementList.length; s++) {
        const surroundElement = surroundElementList[s]
        const floatPosition = surroundElement.imgFloatPosition!
        if (floatPosition.pageNo !== pageNo) continue
        const width = surroundElement.width! * scale
        const height = surroundElement.height! * scale
        const rotatedSize = getRotatedRectSize(
          width,
          height,
          surroundElement.imgRotation || 0
        )
        const surroundRect = {
          ...floatPosition,
          x: floatPosition.x * scale + (rotatedSize.width - width) / 2,
          y: floatPosition.y * scale + (rotatedSize.height - height) / 2,
          width: rotatedSize.width,
          height: rotatedSize.height
        }
        if (isRectIntersect(rowElementRect, surroundRect)) {
          row.isSurround = true
          // 需向左移动距离：浮动元素宽度 + 浮动元素左上坐标 - 元素左上坐标
          const translateX =
            surroundRect.width + surroundRect.x - rowElementRect.x
          rowElement.left = translateX
          // 增加行宽
          row.width += translateX
          rowIncreaseWidth += translateX
          // 下个元素起始位置：浮动元素右坐标 - 元素宽度
          x = surroundRect.x + surroundRect.width
          // 检测宽度是否足够，不够则移动到下一行，并还原状态
          if (row.width + rowElementRect.width > availableWidth) {
            rowElement.left = 0
            row.width -= rowIncreaseWidth
            break
          }
        }
      }
    }
    return { x, rowIncreaseWidth }
  }
}
