import { LINE_SHAPE_TYPES } from '../../../../dataset/constant/Shape'
import { ShapeType } from '../../../../dataset/enum/Shape'
import type {
  ICustomShape,
  IShapePathContext,
  IShapePathPayload
} from '../../../../interface/Shape'
import { PathCompiler } from '../../../render/svg/scene/PathCompiler'

const BUILTIN_SHAPE_TYPES = new Set<string>(Object.values(ShapeType))

interface IPoint {
  x: number
  y: number
}

function polygon(ctx: IShapePathContext, points: IPoint[]) {
  if (!points.length) return
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y)
  }
  ctx.closePath()
}

function regularPolygon(
  ctx: IShapePathContext,
  x: number,
  y: number,
  width: number,
  height: number,
  count: number,
  startAngle = -Math.PI / 2
) {
  const points: IPoint[] = []
  for (let i = 0; i < count; i++) {
    const angle = startAngle + (Math.PI * 2 * i) / count
    points.push({
      x: x + width / 2 + (width / 2) * Math.cos(angle),
      y: y + height / 2 + (height / 2) * Math.sin(angle)
    })
  }
  polygon(ctx, points)
}

function star(
  ctx: IShapePathContext,
  x: number,
  y: number,
  width: number,
  height: number,
  count: number,
  innerRatio: number
) {
  const points: IPoint[] = []
  for (let i = 0; i < count * 2; i++) {
    const angle = -Math.PI / 2 + (Math.PI * i) / count
    const ratio = i % 2 === 0 ? 1 : innerRatio
    points.push({
      x: x + width / 2 + (width / 2) * ratio * Math.cos(angle),
      y: y + height / 2 + (height / 2) * ratio * Math.sin(angle)
    })
  }
  polygon(ctx, points)
}

function roundedRect(
  ctx: IShapePathContext,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2))
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function ellipse(
  ctx: IShapePathContext,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const kappa = 0.5522847498
  const ox = (width / 2) * kappa
  const oy = (height / 2) * kappa
  const xe = x + width
  const ye = y + height
  const xm = x + width / 2
  const ym = y + height / 2
  ctx.moveTo(x, ym)
  ctx.bezierCurveTo(x, ym - oy, xm - ox, y, xm, y)
  ctx.bezierCurveTo(xm + ox, y, xe, ym - oy, xe, ym)
  ctx.bezierCurveTo(xe, ym + oy, xm + ox, ye, xm, ye)
  ctx.bezierCurveTo(xm - ox, ye, x, ym + oy, x, ym)
  ctx.closePath()
}

function cloud(
  ctx: IShapePathContext,
  x: number,
  y: number,
  width: number,
  height: number
) {
  ctx.moveTo(x + width * 0.2, y + height * 0.78)
  ctx.bezierCurveTo(
    x - width * 0.03,
    y + height * 0.72,
    x + width * 0.01,
    y + height * 0.42,
    x + width * 0.2,
    y + height * 0.4
  )
  ctx.bezierCurveTo(
    x + width * 0.18,
    y + height * 0.14,
    x + width * 0.42,
    y + height * 0.05,
    x + width * 0.55,
    y + height * 0.22
  )
  ctx.bezierCurveTo(
    x + width * 0.72,
    y + height * 0.03,
    x + width * 0.94,
    y + height * 0.19,
    x + width * 0.86,
    y + height * 0.4
  )
  ctx.bezierCurveTo(
    x + width * 1.06,
    y + height * 0.43,
    x + width * 1.03,
    y + height * 0.74,
    x + width * 0.82,
    y + height * 0.78
  )
  ctx.bezierCurveTo(
    x + width * 0.74,
    y + height * 0.98,
    x + width * 0.48,
    y + height * 0.98,
    x + width * 0.43,
    y + height * 0.82
  )
  ctx.bezierCurveTo(
    x + width * 0.34,
    y + height * 0.94,
    x + width * 0.24,
    y + height * 0.9,
    x + width * 0.2,
    y + height * 0.78
  )
  ctx.closePath()
}

function arrowHead(
  ctx: IShapePathContext,
  from: IPoint,
  to: IPoint,
  size: number
) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const wing = Math.PI * 0.82
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(
    to.x + size * Math.cos(angle - wing),
    to.y + size * Math.sin(angle - wing)
  )
  ctx.moveTo(to.x, to.y)
  ctx.lineTo(
    to.x + size * Math.cos(angle + wing),
    to.y + size * Math.sin(angle + wing)
  )
}

function horizontalArrow(
  ctx: IShapePathContext,
  x: number,
  y: number,
  width: number,
  height: number,
  direction: 'right' | 'left' | 'both'
) {
  const head = Math.min(width * 0.38, height * 0.7)
  const bodyTop = y + height * 0.28
  const bodyBottom = y + height * 0.72
  const points: IPoint[] = []
  if (direction === 'left' || direction === 'both') {
    points.push(
      { x, y: y + height / 2 },
      { x: x + head, y },
      { x: x + head, y: bodyTop }
    )
  } else {
    points.push({ x, y: bodyTop })
  }
  if (direction === 'right' || direction === 'both') {
    points.push(
      { x: x + width - head, y: bodyTop },
      { x: x + width - head, y },
      { x: x + width, y: y + height / 2 },
      { x: x + width - head, y: y + height },
      { x: x + width - head, y: bodyBottom }
    )
  } else {
    points.push({ x: x + width, y: bodyTop }, { x: x + width, y: bodyBottom })
  }
  if (direction === 'left' || direction === 'both') {
    points.push({ x: x + head, y: bodyBottom }, { x: x + head, y: y + height })
  } else {
    points.push({ x, y: bodyBottom })
  }
  polygon(ctx, points)
}

function verticalArrow(
  ctx: IShapePathContext,
  x: number,
  y: number,
  width: number,
  height: number,
  direction: 'up' | 'down' | 'both'
) {
  const head = Math.min(height * 0.38, width * 0.7)
  const bodyLeft = x + width * 0.28
  const bodyRight = x + width * 0.72
  const points: IPoint[] = []
  if (direction === 'up' || direction === 'both') {
    points.push(
      { x: x + width / 2, y },
      { x, y: y + head },
      { x: bodyLeft, y: y + head }
    )
  } else {
    points.push({ x: bodyLeft, y })
  }
  if (direction === 'down' || direction === 'both') {
    points.push(
      { x: bodyLeft, y: y + height - head },
      { x, y: y + height - head },
      { x: x + width / 2, y: y + height },
      { x: x + width, y: y + height - head },
      { x: bodyRight, y: y + height - head }
    )
  } else {
    points.push({ x: bodyLeft, y: y + height }, { x: bodyRight, y: y + height })
  }
  if (direction === 'up' || direction === 'both') {
    points.push({ x: bodyRight, y: y + head }, { x: x + width, y: y + head })
  } else {
    points.push({ x: bodyRight, y })
  }
  polygon(ctx, points)
}

function drawLineShape(
  ctx: IShapePathContext,
  type: ShapeType,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const start = { x, y }
  const end = { x: x + width, y: y + height }
  const length = Math.max(Math.hypot(width, height), 1)
  const headSize = Math.min(24, Math.max(6, length * 0.16))
  if (type === ShapeType.ELBOW_CONNECTOR) {
    const middleX = x + width / 2
    ctx.moveTo(x, y)
    ctx.lineTo(middleX, y)
    ctx.lineTo(middleX, y + height)
    ctx.lineTo(end.x, end.y)
    arrowHead(ctx, { x: middleX, y: y + height }, end, headSize)
    return
  }
  if (type === ShapeType.CURVED_CONNECTOR) {
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x + width / 2, y, x + width / 2, y + height, end.x, end.y)
    arrowHead(ctx, { x: x + width / 2, y: y + height }, end, headSize)
    return
  }
  ctx.moveTo(start.x, start.y)
  ctx.lineTo(end.x, end.y)
  if (type === ShapeType.LINE_ARROW || type === ShapeType.LINE_DOUBLE_ARROW) {
    arrowHead(ctx, start, end, headSize)
  }
  if (type === ShapeType.LINE_DOUBLE_ARROW) {
    arrowHead(ctx, end, start, headSize)
  }
}

interface IShapePathOption {
  properties?: Record<string, unknown>
  customShapeList?: ICustomShape[]
}

function getCustomShape(type: string, customShapeList: ICustomShape[]) {
  if (BUILTIN_SHAPE_TYPES.has(type)) return null
  return customShapeList.find(shape => shape.type === type) || null
}

export function isLineShape(
  type: ShapeType | string,
  customShapeList: ICustomShape[] = []
) {
  if (LINE_SHAPE_TYPES.has(type as ShapeType)) return true
  return !!getCustomShape(type, customShapeList)?.isLine
}

/** 在指定轴对齐矩形内构建形状路径，调用方负责变换、填充和描边。 */
export function drawShapePath(
  ctx: IShapePathContext,
  type: ShapeType | string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: IShapePathOption = {}
) {
  const { properties = {}, customShapeList = [] } = options
  const customShape = getCustomShape(type, customShapeList)
  if (customShape) {
    const payload: IShapePathPayload = {
      x,
      y,
      width,
      height,
      properties
    }
    customShape.draw(ctx, payload)
    return
  }
  if (LINE_SHAPE_TYPES.has(type as ShapeType)) {
    drawLineShape(ctx, type as ShapeType, x, y, width, height)
    return
  }
  switch (type) {
    case ShapeType.RECT:
    case ShapeType.FLOWCHART_PROCESS:
      ctx.rect(x, y, width, height)
      break
    case ShapeType.ROUND_RECT:
    case ShapeType.FLOWCHART_TERMINATOR:
      roundedRect(ctx, x, y, width, height, Math.min(width, height) * 0.18)
      break
    case ShapeType.SNIP_RECT:
      polygon(ctx, [
        { x: x + width * 0.25, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height },
        { x, y: y + height * 0.25 }
      ])
      break
    case ShapeType.ELLIPSE:
      ellipse(ctx, x, y, width, height)
      break
    case ShapeType.TRIANGLE:
      polygon(ctx, [
        { x: x + width / 2, y },
        { x: x + width, y: y + height },
        { x, y: y + height }
      ])
      break
    case ShapeType.RIGHT_TRIANGLE:
      polygon(ctx, [
        { x, y },
        { x: x + width, y: y + height },
        { x, y: y + height }
      ])
      break
    case ShapeType.DIAMOND:
    case ShapeType.FLOWCHART_DECISION:
      polygon(ctx, [
        { x: x + width / 2, y },
        { x: x + width, y: y + height / 2 },
        { x: x + width / 2, y: y + height },
        { x, y: y + height / 2 }
      ])
      break
    case ShapeType.PENTAGON:
      regularPolygon(ctx, x, y, width, height, 5)
      break
    case ShapeType.HEXAGON:
      regularPolygon(ctx, x, y, width, height, 6, 0)
      break
    case ShapeType.OCTAGON:
      regularPolygon(ctx, x, y, width, height, 8, Math.PI / 8)
      break
    case ShapeType.PARALLELOGRAM:
    case ShapeType.FLOWCHART_DATA:
      polygon(ctx, [
        { x: x + width * 0.25, y },
        { x: x + width, y },
        { x: x + width * 0.75, y: y + height },
        { x, y: y + height }
      ])
      break
    case ShapeType.TRAPEZOID:
      polygon(ctx, [
        { x: x + width * 0.22, y },
        { x: x + width * 0.78, y },
        { x: x + width, y: y + height },
        { x, y: y + height }
      ])
      break
    case ShapeType.CROSS:
    case ShapeType.MATH_PLUS:
      polygon(ctx, [
        { x: x + width * 0.35, y },
        { x: x + width * 0.65, y },
        { x: x + width * 0.65, y: y + height * 0.35 },
        { x: x + width, y: y + height * 0.35 },
        { x: x + width, y: y + height * 0.65 },
        { x: x + width * 0.65, y: y + height * 0.65 },
        { x: x + width * 0.65, y: y + height },
        { x: x + width * 0.35, y: y + height },
        { x: x + width * 0.35, y: y + height * 0.65 },
        { x, y: y + height * 0.65 },
        { x, y: y + height * 0.35 },
        { x: x + width * 0.35, y: y + height * 0.35 }
      ])
      break
    case ShapeType.RING: {
      const outerRadius = Math.min(width, height) / 2
      const innerRadius = outerRadius * 0.55
      const cx = x + width / 2
      const cy = y + height / 2
      ctx.moveTo(cx + outerRadius, cy)
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2)
      ctx.closePath()
      ctx.moveTo(cx + innerRadius, cy)
      ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2, true)
      ctx.closePath()
      break
    }
    case ShapeType.HEART:
      ctx.moveTo(x + width / 2, y + height * 0.9)
      ctx.bezierCurveTo(
        x + width * 0.42,
        y + height * 0.78,
        x,
        y + height * 0.55,
        x,
        y + height * 0.3
      )
      ctx.bezierCurveTo(
        x,
        y,
        x + width * 0.38,
        y - height * 0.06,
        x + width / 2,
        y + height * 0.25
      )
      ctx.bezierCurveTo(
        x + width * 0.62,
        y - height * 0.06,
        x + width,
        y,
        x + width,
        y + height * 0.3
      )
      ctx.bezierCurveTo(
        x + width,
        y + height * 0.55,
        x + width * 0.58,
        y + height * 0.78,
        x + width / 2,
        y + height * 0.9
      )
      ctx.closePath()
      break
    case ShapeType.CLOUD:
      cloud(ctx, x, y, width, height)
      break
    case ShapeType.RIGHT_ARROW:
      horizontalArrow(ctx, x, y, width, height, 'right')
      break
    case ShapeType.LEFT_ARROW:
      horizontalArrow(ctx, x, y, width, height, 'left')
      break
    case ShapeType.LEFT_RIGHT_ARROW:
      horizontalArrow(ctx, x, y, width, height, 'both')
      break
    case ShapeType.UP_ARROW:
      verticalArrow(ctx, x, y, width, height, 'up')
      break
    case ShapeType.DOWN_ARROW:
      verticalArrow(ctx, x, y, width, height, 'down')
      break
    case ShapeType.UP_DOWN_ARROW:
      verticalArrow(ctx, x, y, width, height, 'both')
      break
    case ShapeType.QUAD_ARROW: {
      const arm = Math.min(width, height) * 0.2
      polygon(ctx, [
        { x: x + width / 2, y },
        { x: x + width / 2 - arm, y: y + arm },
        { x: x + width * 0.4, y: y + arm },
        { x: x + width * 0.4, y: y + height * 0.4 },
        { x: x + arm, y: y + height * 0.4 },
        { x: x + arm, y: y + height / 2 - arm },
        { x, y: y + height / 2 },
        { x: x + arm, y: y + height / 2 + arm },
        { x: x + arm, y: y + height * 0.6 },
        { x: x + width * 0.4, y: y + height * 0.6 },
        { x: x + width * 0.4, y: y + height - arm },
        { x: x + width / 2 - arm, y: y + height - arm },
        { x: x + width / 2, y: y + height },
        { x: x + width / 2 + arm, y: y + height - arm },
        { x: x + width * 0.6, y: y + height - arm },
        { x: x + width * 0.6, y: y + height * 0.6 },
        { x: x + width - arm, y: y + height * 0.6 },
        { x: x + width - arm, y: y + height / 2 + arm },
        { x: x + width, y: y + height / 2 },
        { x: x + width - arm, y: y + height / 2 - arm },
        { x: x + width - arm, y: y + height * 0.4 },
        { x: x + width * 0.6, y: y + height * 0.4 },
        { x: x + width * 0.6, y: y + arm },
        { x: x + width / 2 + arm, y: y + arm }
      ])
      break
    }
    case ShapeType.MATH_MINUS:
      ctx.rect(x, y + height * 0.4, width, height * 0.2)
      break
    case ShapeType.MATH_MULTIPLY: {
      const arm = Math.min(width, height) * 0.16
      polygon(ctx, [
        { x: x + arm, y },
        { x: x + width / 2, y: y + height / 2 - arm },
        { x: x + width - arm, y },
        { x: x + width, y: y + arm },
        { x: x + width / 2 + arm, y: y + height / 2 },
        { x: x + width, y: y + height - arm },
        { x: x + width - arm, y: y + height },
        { x: x + width / 2, y: y + height / 2 + arm },
        { x: x + arm, y: y + height },
        { x, y: y + height - arm },
        { x: x + width / 2 - arm, y: y + height / 2 },
        { x, y: y + arm }
      ])
      break
    }
    case ShapeType.MATH_DIVIDE:
      ctx.rect(x, y + height * 0.44, width, height * 0.12)
      ellipse(ctx, x + width * 0.4, y, width * 0.2, height * 0.2)
      ellipse(ctx, x + width * 0.4, y + height * 0.8, width * 0.2, height * 0.2)
      break
    case ShapeType.MATH_EQUAL:
      ctx.rect(x, y + height * 0.25, width, height * 0.15)
      ctx.rect(x, y + height * 0.6, width, height * 0.15)
      break
    case ShapeType.MATH_NOT_EQUAL:
      ctx.rect(x, y + height * 0.25, width, height * 0.15)
      ctx.rect(x, y + height * 0.6, width, height * 0.15)
      polygon(ctx, [
        { x: x + width * 0.58, y },
        { x: x + width * 0.72, y },
        { x: x + width * 0.42, y: y + height },
        { x: x + width * 0.28, y: y + height }
      ])
      break
    case ShapeType.FLOWCHART_DOCUMENT:
      ctx.moveTo(x, y)
      ctx.lineTo(x + width, y)
      ctx.lineTo(x + width, y + height * 0.82)
      ctx.bezierCurveTo(
        x + width * 0.75,
        y + height * 0.68,
        x + width * 0.55,
        y + height,
        x + width * 0.3,
        y + height * 0.86
      )
      ctx.quadraticCurveTo(x + width * 0.12, y + height * 0.76, x, y + height)
      ctx.closePath()
      break
    case ShapeType.FLOWCHART_DATABASE:
      ctx.moveTo(x, y + height * 0.15)
      ctx.bezierCurveTo(
        x,
        y - height * 0.05,
        x + width,
        y - height * 0.05,
        x + width,
        y + height * 0.15
      )
      ctx.lineTo(x + width, y + height * 0.85)
      ctx.bezierCurveTo(
        x + width,
        y + height * 1.05,
        x,
        y + height * 1.05,
        x,
        y + height * 0.85
      )
      ctx.closePath()
      ctx.moveTo(x, y + height * 0.15)
      ctx.bezierCurveTo(
        x,
        y + height * 0.35,
        x + width,
        y + height * 0.35,
        x + width,
        y + height * 0.15
      )
      break
    case ShapeType.FLOWCHART_MANUAL_OPERATION:
      polygon(ctx, [
        { x, y },
        { x: x + width, y },
        { x: x + width * 0.78, y: y + height },
        { x: x + width * 0.22, y: y + height }
      ])
      break
    case ShapeType.FLOWCHART_PREPARATION:
      polygon(ctx, [
        { x: x + width * 0.2, y },
        { x: x + width * 0.8, y },
        { x: x + width, y: y + height / 2 },
        { x: x + width * 0.8, y: y + height },
        { x: x + width * 0.2, y: y + height },
        { x, y: y + height / 2 }
      ])
      break
    case ShapeType.STAR_4:
      star(ctx, x, y, width, height, 4, 0.28)
      break
    case ShapeType.STAR_5:
      star(ctx, x, y, width, height, 5, 0.42)
      break
    case ShapeType.STAR_6:
      star(ctx, x, y, width, height, 6, 0.55)
      break
    case ShapeType.RIBBON:
      polygon(ctx, [
        { x, y: y + height * 0.15 },
        { x: x + width, y: y + height * 0.15 },
        { x: x + width * 0.82, y: y + height / 2 },
        { x: x + width, y: y + height * 0.85 },
        { x, y: y + height * 0.85 },
        { x: x + width * 0.18, y: y + height / 2 }
      ])
      break
    case ShapeType.WAVE:
      ctx.moveTo(x, y + height * 0.2)
      ctx.bezierCurveTo(
        x + width * 0.25,
        y,
        x + width * 0.75,
        y + height * 0.4,
        x + width,
        y + height * 0.2
      )
      ctx.lineTo(x + width, y + height * 0.8)
      ctx.bezierCurveTo(
        x + width * 0.75,
        y + height,
        x + width * 0.25,
        y + height * 0.6,
        x,
        y + height * 0.8
      )
      ctx.closePath()
      break
    case ShapeType.RECT_CALLOUT:
      polygon(ctx, [
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height * 0.7 },
        { x: x + width * 0.52, y: y + height * 0.7 },
        { x: x + width * 0.35, y: y + height },
        { x: x + width * 0.4, y: y + height * 0.7 },
        { x, y: y + height * 0.7 }
      ])
      break
    case ShapeType.ROUND_RECT_CALLOUT:
      roundedRect(
        ctx,
        x,
        y,
        width,
        height * 0.7,
        Math.min(width, height) * 0.12
      )
      polygon(ctx, [
        { x: x + width * 0.35, y: y + height * 0.65 },
        { x: x + width * 0.52, y: y + height * 0.65 },
        { x: x + width * 0.35, y: y + height }
      ])
      break
    case ShapeType.OVAL_CALLOUT:
      ellipse(ctx, x, y, width, height * 0.72)
      polygon(ctx, [
        { x: x + width * 0.35, y: y + height * 0.62 },
        { x: x + width * 0.52, y: y + height * 0.65 },
        { x: x + width * 0.35, y: y + height }
      ])
      break
    case ShapeType.CLOUD_CALLOUT:
      cloud(ctx, x, y, width, height * 0.75)
      polygon(ctx, [
        { x: x + width * 0.35, y: y + height * 0.64 },
        { x: x + width * 0.52, y: y + height * 0.66 },
        { x: x + width * 0.35, y: y + height }
      ])
      break
    default:
      ctx.rect(x, y, width, height)
  }
}

/** 生成用于图库缩略图或外部 SVG 的矢量路径。 */
export function getShapePathData(
  type: ShapeType | string,
  x = 0,
  y = 0,
  width = 100,
  height = 100,
  options: IShapePathOption = {}
): string {
  const compiler = new PathCompiler()
  drawShapePath(compiler, type, x, y, width, height, options)
  return compiler.getPathData()
}
