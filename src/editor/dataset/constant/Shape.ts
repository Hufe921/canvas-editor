import type { IShapeCatalogGroup } from '../../interface/Shape'
import { ShapeCategory, ShapeType } from '../enum/Shape'

export const SHAPE_MIN_SIZE = 2
export const SHAPE_DEFAULT_SIZE = 120
export const SHAPE_DEFAULT_HEIGHT = 80

export const defaultShapeAttr = {
  fillColor: '#dbeafe',
  strokeColor: '#2b6cb0',
  strokeWidth: 2,
  opacity: 1,
  fillOpacity: 1,
  strokeOpacity: 1,
  textColor: '#1f2937',
  fontSize: 16
}

export const SHAPE_CATALOG: IShapeCatalogGroup[] = [
  {
    category: ShapeCategory.LINE,
    children: [
      { type: ShapeType.LINE },
      { type: ShapeType.LINE_ARROW },
      { type: ShapeType.LINE_DOUBLE_ARROW },
      { type: ShapeType.ELBOW_CONNECTOR },
      { type: ShapeType.CURVED_CONNECTOR }
    ]
  },
  {
    category: ShapeCategory.RECT,
    children: [
      { type: ShapeType.RECT },
      { type: ShapeType.ROUND_RECT },
      { type: ShapeType.SNIP_RECT }
    ]
  },
  {
    category: ShapeCategory.BASIC,
    children: [
      { type: ShapeType.ELLIPSE },
      { type: ShapeType.TRIANGLE },
      { type: ShapeType.RIGHT_TRIANGLE },
      { type: ShapeType.DIAMOND },
      { type: ShapeType.PENTAGON },
      { type: ShapeType.HEXAGON },
      { type: ShapeType.OCTAGON },
      { type: ShapeType.PARALLELOGRAM },
      { type: ShapeType.TRAPEZOID },
      { type: ShapeType.CROSS },
      { type: ShapeType.RING },
      { type: ShapeType.HEART },
      { type: ShapeType.CLOUD }
    ]
  },
  {
    category: ShapeCategory.ARROW,
    children: [
      { type: ShapeType.RIGHT_ARROW },
      { type: ShapeType.LEFT_ARROW },
      { type: ShapeType.UP_ARROW },
      { type: ShapeType.DOWN_ARROW },
      { type: ShapeType.LEFT_RIGHT_ARROW },
      { type: ShapeType.UP_DOWN_ARROW },
      { type: ShapeType.QUAD_ARROW }
    ]
  },
  {
    category: ShapeCategory.EQUATION,
    children: [
      { type: ShapeType.MATH_PLUS },
      { type: ShapeType.MATH_MINUS },
      { type: ShapeType.MATH_MULTIPLY },
      { type: ShapeType.MATH_DIVIDE },
      { type: ShapeType.MATH_EQUAL },
      { type: ShapeType.MATH_NOT_EQUAL }
    ]
  },
  {
    category: ShapeCategory.FLOWCHART,
    children: [
      { type: ShapeType.FLOWCHART_PROCESS },
      { type: ShapeType.FLOWCHART_DECISION },
      { type: ShapeType.FLOWCHART_TERMINATOR },
      { type: ShapeType.FLOWCHART_DATA },
      { type: ShapeType.FLOWCHART_DOCUMENT },
      { type: ShapeType.FLOWCHART_DATABASE },
      { type: ShapeType.FLOWCHART_MANUAL_OPERATION },
      { type: ShapeType.FLOWCHART_PREPARATION }
    ]
  },
  {
    category: ShapeCategory.STAR_BANNER,
    children: [
      { type: ShapeType.STAR_4 },
      { type: ShapeType.STAR_5 },
      { type: ShapeType.STAR_6 },
      { type: ShapeType.RIBBON },
      { type: ShapeType.WAVE }
    ]
  },
  {
    category: ShapeCategory.CALLOUT,
    children: [
      { type: ShapeType.RECT_CALLOUT },
      { type: ShapeType.ROUND_RECT_CALLOUT },
      { type: ShapeType.OVAL_CALLOUT },
      { type: ShapeType.CLOUD_CALLOUT }
    ]
  }
]

export const LINE_SHAPE_TYPES = new Set<ShapeType>([
  ShapeType.LINE,
  ShapeType.LINE_ARROW,
  ShapeType.LINE_DOUBLE_ARROW,
  ShapeType.ELBOW_CONNECTOR,
  ShapeType.CURVED_CONNECTOR
])
