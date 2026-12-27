import { describe, expect, it } from 'vitest'
import {
  getShapePathData,
  isLineShape
} from '@/editor/core/draw/particle/shape/ShapePath'
import { SHAPE_CATALOG } from '@/editor/dataset/constant/Shape'
import { ShapeType } from '@/editor/dataset/enum/Shape'
import type { ICustomShape } from '@/editor/interface/Shape'

const catalogItems = SHAPE_CATALOG.flatMap(group => group.children)

describe('ShapePath', () => {
  it('图库包含 8 类 51 种不重复形状', () => {
    expect(SHAPE_CATALOG).toHaveLength(8)
    expect(catalogItems).toHaveLength(51)
    expect(new Set(catalogItems.map(item => item.type)).size).toBe(51)
  })

  it.each(catalogItems)('$type 可生成有效矢量路径', ({ type }) => {
    const path = getShapePathData(type, 0, 0, 120, 80)
    expect(path.length).toBeGreaterThan(0)
    expect(path).not.toContain('NaN')
    expect(path).not.toContain('Infinity')
  })

  it('所有形状均支持非等比尺寸', () => {
    for (const { type } of catalogItems) {
      const path = getShapePathData(type, 4, 8, 37, 91)
      expect(path.length).toBeGreaterThan(0)
      expect(path).not.toContain('NaN')
    }
  })

  const customShape: ICustomShape = {
    type: 'ticket',
    name: '票券',
    draw(ctx, { x, y, width, height, properties }) {
      const notch = Number(properties.notch) || 0
      ctx.moveTo(x + notch, y)
      ctx.lineTo(x + width, y)
      ctx.lineTo(x + width, y + height)
      ctx.lineTo(x, y + height)
      ctx.closePath()
    }
  }

  it('自定义路径读取可序列化属性', () => {
    const getPath = (notch: number) =>
      getShapePathData('ticket', 0, 0, 120, 80, {
        properties: { notch },
        customShapeList: [customShape]
      })
    expect(getPath(12)).not.toBe(getPath(24))
    expect(getPath(12)).toContain('M 12 0')
  })

  it('自定义形状可声明为线条', () => {
    const lineShape = { ...customShape, isLine: true }
    expect(isLineShape('ticket', [lineShape])).toBe(true)
    expect(isLineShape('ticket', [customShape])).toBe(false)
    expect(isLineShape(ShapeType.LINE, [lineShape])).toBe(true)
  })

  it('内置类型优先于同名自定义形状', () => {
    const rectShape = { ...customShape, type: ShapeType.RECT }
    const path = getShapePathData(ShapeType.RECT, 0, 0, 120, 80, {
      customShapeList: [rectShape]
    })
    expect(path).toBe(getShapePathData(ShapeType.RECT, 0, 0, 120, 80))
  })
})
