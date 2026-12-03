import { IPadding } from './Common'
import { IElement } from './Element'

export interface IInsertTextBoxOption {
  id?: string
  // 相对光标所在页左上角的坐标（未缩放单位），缺省时定位到光标位置
  x?: number
  y?: number
  width?: number
  height?: number
  padding?: IPadding
  borderColor?: string
  borderWidth?: number
  backgroundColor?: string
  // 文本框初始内容
  value?: IElement[]
}

export interface ISetTextBoxValueOption {
  id: string
  value: IElement[]
}

export interface ISetTextBoxPropertiesOption {
  id: string
  x?: number
  y?: number
  width?: number
  height?: number
  padding?: IPadding
  borderColor?: string
  borderWidth?: number
  backgroundColor?: string
}

export interface IGetTextBoxValueOption {
  id: string
}

export interface IGetTextBoxValueResult {
  id: string
  value: IElement[]
}

export interface ILocationTextBoxOption {
  // 为 true 时选中文本框本身（可拖动/缩放），缺省定位到文本框内容末尾
  isSelectObject?: boolean
}
