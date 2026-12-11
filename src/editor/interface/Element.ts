import { ImageDisplay } from '../dataset/enum/Common'
import { ControlComponent } from '../dataset/enum/Control'
import { PaperDirection } from '../dataset/enum/Editor'
import { TextDirection } from '../dataset/enum/TextDirection'
import { ElementType } from '../dataset/enum/Element'
import { TraceType } from '../dataset/enum/Trace'
import { ListStyle, ListType } from '../dataset/enum/List'
import { RowFlex } from '../dataset/enum/Row'
import { TabStopLeader, TabStopType } from '../dataset/enum/TabStop'
import { TitleLevel } from '../dataset/enum/Title'
import { VerticalAlign } from '../dataset/enum/VerticalAlign'
import { TableBorder, TableDisplay } from '../dataset/enum/table/Table'
import { IArea } from './Area'
import { IBlock } from './Block'
import { ICheckbox } from './Checkbox'
import { IPadding } from './Common'
import { IControl } from './Control'
import { IRadio } from './Radio'
import { ITextDecoration } from './Text'
import { IShapeElement } from './Shape'
import { ITitle } from './Title'
import { IColgroup } from './table/Colgroup'
import { ITd } from './table/Td'
import { ITr } from './table/Tr'

export interface IElementBasic {
  id?: string
  type?: ElementType
  value: string
  extension?: unknown
  externalId?: string
  hint?: string // 悬浮提示文案
}

export interface IElementStyle {
  font?: string
  size?: number
  width?: number
  height?: number
  bold?: boolean
  color?: string
  highlight?: string
  italic?: boolean
  underline?: boolean
  strikeout?: boolean
  direction?: TextDirection
  rowFlex?: RowFlex
  rowMargin?: number
  spacingBefore?: number
  spacingAfter?: number
  indentLeft?: number
  indentRight?: number
  // 首行相对左缩进的额外偏移，负数为悬挂缩进
  indentFirstLine?: number
  // 段落制表位（距版心左缘，随段内元素存储）
  tabStops?: ITabStop[]
  level?: TitleLevel
  title?: ITitle
  letterSpacing?: number
  textDecoration?: ITextDecoration
}

export interface ITabStop {
  // 距版心左缘的距离
  position: number
  type: TabStopType
  // TAB 推进空隙的填充样式
  leader?: TabStopLeader
}

export interface IElementRule {
  hide?: boolean
}

export interface IElementGroup {
  groupIds?: string[]
}

export interface ITraceRecord {
  type: TraceType
  author?: string
  timestamp?: number
}

export interface IElementTrace {
  trace?: ITraceRecord[]
}

export interface ITitleElement {
  valueList?: IElement[]
  level?: TitleLevel
  titleId?: string
  title?: ITitle
}

export interface IListElement {
  valueList?: IElement[]
  listType?: ListType
  listStyle?: ListStyle
  listId?: string
  listWrap?: boolean
  listLevel?: number
}

export interface ITableAttr {
  colgroup?: IColgroup[]
  trList?: ITr[]
  borderType?: TableBorder
  borderColor?: string
  borderWidth?: number
  borderExternalWidth?: number
  translateX?: number
  tableDisplay?: TableDisplay
  // 非独占行时同行内容相对表格的垂直对齐（默认顶端）
  verticalAlign?: VerticalAlign
}

export interface ITableRule {
  tableToolDisabled?: boolean
}

export interface ITableElement {
  tdId?: string
  trId?: string
  tableId?: string
  conceptId?: string
}

export type ITable = ITableAttr & ITableRule & ITableElement

export interface IHyperlinkElement {
  valueList?: IElement[]
  url?: string
  hyperlinkId?: string
}

export interface ISuperscriptSubscript {
  actualSize?: number
}

export interface ISeparator {
  dashArray?: number[]
  lineWidth?: number
}

export interface IControlElement {
  control?: IControl
  controlId?: string
  controlComponent?: ControlComponent
  isControlMinWidthPlaceholder?: boolean
}

export interface ICheckboxElement {
  checkbox?: ICheckbox
}

export interface IRadioElement {
  radio?: IRadio
}

export interface ILaTexElement {
  laTexSVG?: string
}

export interface IDateElement {
  dateFormat?: string
  dateId?: string
}

export interface IImageRule {
  imgToolDisabled?: boolean
  imgPreviewDisabled?: boolean
}

export interface IImageCrop {
  x: number
  y: number
  width: number
  height: number
}

export interface IImageCaption {
  value: string
  color?: string
  font?: string
  size?: number
  top?: number
}

export interface IImgCaptionOption {
  color?: string
  font?: string
  size?: number
  top?: number
}

export interface IListOption {
  inheritStyle?: boolean // 是否让列表序号继承文字样式
}

export interface IImageBasic {
  imgDisplay?: ImageDisplay
  imgFloatPosition?: {
    x: number
    y: number
    pageNo?: number
  }
  imgCrop?: IImageCrop
  // 顺时针旋转角度（度）
  imgRotation?: number
  imgCaption?: IImageCaption
}

export type IImageElement = IImageBasic & IImageRule

export interface IBlockElement {
  block?: IBlock
}

export interface IAreaElement {
  valueList?: IElement[]
  areaId?: string
  areaIndex?: number
  area?: IArea
}

export interface ILabelElement {
  labelId?: string
  label?: {
    color?: string
    backgroundColor?: string
    borderRadius?: number
    padding?: IPadding
  }
}

export interface IPageBreakElement {
  // 分页符之后页面的纸张方向
  paperDirection?: PaperDirection
}

export interface IFootnoteElement {
  footnoteId?: string
}

export interface ITextBoxAttr {
  // 相对锚点所在页左上角的坐标（未缩放单位）
  x?: number
  y?: number
  padding?: IPadding
  borderColor?: string
  borderWidth?: number
  backgroundColor?: string
}

export interface ITextBoxElement {
  textBox?: ITextBoxAttr
}

export type IElement = IElementBasic &
  IElementStyle &
  IElementRule &
  IElementGroup &
  IElementTrace &
  ITable &
  IHyperlinkElement &
  ISuperscriptSubscript &
  ISeparator &
  IControlElement &
  ICheckboxElement &
  IRadioElement &
  ILaTexElement &
  IDateElement &
  IImageElement &
  IBlockElement &
  ITitleElement &
  IListElement &
  IAreaElement &
  ILabelElement &
  IPageBreakElement &
  IFootnoteElement &
  ITextBoxElement &
  IShapeElement

export interface IElementMetrics {
  width: number
  height: number
  boundingBoxAscent: number
  boundingBoxDescent: number
}

export interface IElementPosition {
  pageNo: number
  index: number
  value: string
  rowIndex: number
  rowNo: number
  ascent: number
  lineHeight: number
  left: number
  metrics: IElementMetrics
  isFirstLetter: boolean
  isLastLetter: boolean
  bidiLevel?: number
  columnIndex?: number
  tableFragment?: ITableRowFragment // 表格跨页渲染片段信息
  coordinate: {
    leftTop: number[]
    leftBottom: number[]
    rightTop: number[]
    rightBottom: number[]
  }
}

// 表格跨页渲染片段（数据层保持单一表格，仅渲染时按页拆分行）
export interface ITableRowFragment {
  startTrIndex: number // 片段起始行索引（含）
  endTrIndex: number // 片段结束行索引（不含）
  skipHeight: number // 片段之前所有行高度和（未缩放，与 td.y 同单位）
  repeatHeight: number // 续页回显表头高度和（未缩放，首页为 0）
  repeatTrIndexes?: number[] // 续页需回显的 pagingRepeat 表头行索引
  // 起始行为上一页拆分行的续排：该行在之前页已消耗的高度（未缩放）
  startSplitTrOffset?: number
  // 结束行在本页被拆分：该行截止到本页末累计消耗的高度（未缩放）
  endSplitTrHeight?: number
  // 从之前行带入片段的跨行合并单元格（渲染层缓存，避免逐片段全表扫描）
  carriedTds?: ITd[]
}

export interface IElementFillRect {
  x: number
  y: number
  width: number
  height: number
}

export interface IUpdateElementByIdOption {
  id?: string
  conceptId?: string
  properties: Omit<Partial<IElement>, 'id'>
}

export interface IDeleteElementByIdOption {
  id?: string
  conceptId?: string
}

export interface IGetElementByIdOption {
  id?: string
  conceptId?: string
}

export interface IInsertElementListOption {
  isReplace?: boolean
  isSubmitHistory?: boolean
  ignoreContextKeys?: Array<keyof IElement>
}

export interface ISpliceElementListOption {
  isIgnoreDeletedRule?: boolean
}
