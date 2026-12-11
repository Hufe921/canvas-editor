import { ImageDisplay } from '../dataset/enum/Common'
import { EditorZone } from '../dataset/enum/Editor'
import { IElement, IElementFillRect, IElementPosition } from './Element'
import { BidiCaretAffinity, IRange } from './Range'
import { IRow, IRowElement } from './Row'
import { ITd } from './table/Td'

export interface ICurrentPosition {
  index: number
  x?: number
  y?: number
  isCheckbox?: boolean
  isRadio?: boolean
  isControl?: boolean
  isImage?: boolean
  isLabel?: boolean
  isTable?: boolean
  isFootnote?: boolean
  footnoteId?: string
  footnoteValueIndex?: number
  // 光标位于文本框内容内（数据下标为文本框 valueList 下标）
  isTextBox?: boolean
  textBoxId?: string
  textBoxValueIndex?: number
  // 文本框本身被选中（主文档上下文，光标闭合于锚点元素）
  isTextBoxObject?: boolean
  // 光标位于形状文字内（数据下标为形状 valueList 下标）
  isShape?: boolean
  shapeId?: string
  shapeValueIndex?: number
  // 形状本身被选中（主文档上下文，光标闭合于锚点元素）
  isShapeObject?: boolean
  isDirectHit?: boolean
  trIndex?: number
  tdIndex?: number
  tdValueIndex?: number
  tdId?: string
  trId?: string
  tableId?: string
  tablePath?: ITablePositionContext[]
  zone?: EditorZone
  hitLineStartIndex?: number
  bidiAffinity?: BidiCaretAffinity
}

export interface IGetPositionByXYPayload {
  x: number
  y: number
  pageNo?: number
  isTable?: boolean
  td?: ITd
  // 单元格所属表格元素（定位表格可视原点）
  tableElement?: IElement
  tablePosition?: IElementPosition
  elementList?: IElement[]
  positionList?: IElementPosition[]
}

export type IGetFloatPositionByXYPayload = IGetPositionByXYPayload & {
  imgDisplays: ImageDisplay[]
}

export interface IPositionContext {
  isTable: boolean
  isCheckbox?: boolean
  isRadio?: boolean
  isControl?: boolean
  isImage?: boolean
  isLabel?: boolean
  isDirectHit?: boolean
  isFootnote?: boolean
  footnoteId?: string
  isTextBox?: boolean
  isTextBoxObject?: boolean
  isShape?: boolean
  isShapeObject?: boolean
  index?: number
  trIndex?: number
  tdIndex?: number
  tdId?: string
  trId?: string
  tableId?: string
  tablePath?: ITablePositionContext[]
}

export interface ITablePositionContext {
  index: number
  trIndex: number
  tdIndex: number
  tdId?: string
  trId?: string
  tableId?: string
}

export interface IComputeRowPositionPayload {
  row: IRow
  innerWidth: number
}

export interface IComputePageRowPositionPayload {
  positionList: IElementPosition[]
  rowList: IRow[]
  pageNo: number
  startRowIndex: number
  startIndex: number
  startX: number
  startY: number
  innerWidth: number
  isTable?: boolean
  index?: number
  tdIndex?: number
  trIndex?: number
  tdValueIndex?: number
  zone?: EditorZone
  // 当前单元格所属表格元素（定位表格可视原点）
  tableElement?: IElement
  tablePosition?: IElementPosition
}

export interface IComputePageRowPositionResult {
  x: number
  y: number
  index: number
}

export interface IComputePositionListPayload {
  // 首个变动页码：该页之前的页位置/浮动/跨页表格片段可复用缓存
  fromPageNo?: number
  // 允许逐页验证并复用首个变动页之后内容未变化的页面
  isReuseUnchangedPages?: boolean
}

export interface IFloatPosition {
  pageNo: number
  element: IElement
  position: IElementPosition
  isTable?: boolean
  index?: number
  tdIndex?: number
  trIndex?: number
  tdValueIndex?: number
  zone?: EditorZone
}

export interface ILocationPosition {
  zone: EditorZone
  range: IRange
  positionContext: IPositionContext
}

export interface ISetSurroundPositionPayload {
  row: IRow
  rowElement: IRowElement
  rowElementRect: IElementFillRect
  pageNo: number
  availableWidth: number
  surroundElementList: IElement[]
}
