import { TableDisplay } from '../../dataset/enum/table/Table'
import { IPadding } from '../Common'

export interface ITableOption {
  tdPadding?: IPadding
  defaultTrMinHeight?: number
  defaultColMinWidth?: number
  defaultBorderColor?: string
  overflow?: boolean
}

export interface IInsertTableOption {
  // 排版方式：缺省为独占行（与原有行为一致）
  tableDisplay?: TableDisplay
  // 表格宽度：非独占行且未指定时取上下文宽度的一半
  width?: number
}
