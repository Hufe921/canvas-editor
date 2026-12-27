import type { ImageDisplay } from '../dataset/enum/Common'
import type { ShapeCategory, ShapeType } from '../dataset/enum/Shape'

export interface IShapePathContext {
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number
  ): void
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void
  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean
  ): void
  rect(x: number, y: number, width: number, height: number): void
  closePath(): void
}

export interface IShapePathPayload {
  x: number
  y: number
  width: number
  height: number
  properties: Record<string, unknown>
}

export interface ICustomShape {
  type: string
  name: string
  category?: string
  isLine?: boolean
  draw(ctx: IShapePathContext, payload: IShapePathPayload): void
}

export interface IShapeAttr {
  type: ShapeType | string
  // 相对锚点所在页左上角的坐标（未缩放单位）
  x?: number
  y?: number
  // 顺时针旋转角度（度）
  rotation?: number
  fillColor?: string
  strokeColor?: string
  strokeWidth?: number
  dashArray?: number[]
  // 整体、填充和边框不透明度，取值范围均为 0 到 1
  opacity?: number
  fillOpacity?: number
  strokeOpacity?: number
  flipHorizontal?: boolean
  flipVertical?: boolean
  // 自定义路径生成器的可序列化参数
  properties?: Record<string, unknown>
  // 形状内嵌文字的序列化值，与元素 valueList 同步；双击进入文字编辑
  text?: string
  textColor?: string
  fontSize?: number
}

export interface IShapeElement {
  shape?: IShapeAttr
  // 形状显示模式，缺省浮于文字上方
  shapeDisplay?: ImageDisplay
}

export interface IInsertShapeOption extends Partial<Omit<IShapeAttr, 'type'>> {
  id?: string
  type: ShapeType | string
  width?: number
  height?: number
}

export interface ISetShapePropertiesOption extends Partial<
  Omit<IShapeAttr, 'type'>
> {
  id: string
  type?: ShapeType | string
  width?: number
  height?: number
}

export interface ILocationShapeOption {
  isSelectObject?: boolean
}

export interface IShapeCatalogItem {
  type: ShapeType
}

export interface IShapeCatalogGroup {
  category: ShapeCategory
  children: IShapeCatalogItem[]
}
