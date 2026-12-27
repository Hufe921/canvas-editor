import { afterEach, describe, expect, it, vi } from 'vitest'
import { Draw } from '@/editor/core/draw/Draw'
import { EventBus } from '@/editor/core/event/eventbus/EventBus'
import { Listener } from '@/editor/core/listener/Listener'
import { Override } from '@/editor/core/override/Override'
import { BackendType } from '@/editor/dataset/enum/Editor'
import { ElementType } from '@/editor/dataset/enum/Element'
import { ShapeType } from '@/editor/dataset/enum/Shape'
import type { IElement, IElementPosition } from '@/editor/interface/Element'
import type { IEditorOption } from '@/editor/interface/Editor'
import { formatElementList } from '@/editor/utils/element'
import { mergeOption } from '@/editor/utils/option'

let draw: Draw | null = null

function createDraw(main: IElement[], editorOption: IEditorOption = {}) {
  const container = document.createElement('div')
  document.body.append(container)
  const options = mergeOption({ width: 794, height: 1123, ...editorOption })
  formatElementList(main, {
    editorOptions: options,
    isForceCompensation: true
  })
  draw = new Draw(
    container,
    options,
    {
      header: [{ value: '\n' }],
      main,
      footer: [{ value: '\n' }]
    },
    new Listener(),
    new EventBus(),
    new Override()
  )
  draw.render({ isLazy: false, isSubmitHistory: false })
  return draw
}

function createPointerEvent(
  type: 'mousedown' | 'mousemove',
  target: Element,
  position: IElementPosition,
  isEnd = false
) {
  const { leftTop, rightTop, leftBottom } = position.coordinate
  const event = new MouseEvent(type, {
    bubbles: true,
    clientX: isEnd ? rightTop[0] - 1 : leftTop[0] + 1,
    clientY: (leftTop[1] + leftBottom[1]) / 2
  })
  Object.defineProperty(event, 'target', { value: target })
  return event
}

function dragText(positionList: IElementPosition[]) {
  const editor = draw!
  const page = editor.getPageList()[0]
  Object.defineProperties(page, {
    clientWidth: { value: 794 },
    clientHeight: { value: 1123 }
  })
  page.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 794, height: 1123 }) as DOMRect
  const rangeRender = vi.spyOn(editor.getRange(), 'render')
  const canvasEvent = editor.getCanvasEvent()
  canvasEvent.mousedown(createPointerEvent('mousedown', page, positionList[1]))
  canvasEvent.mousemove(
    createPointerEvent('mousemove', page, positionList.at(-1)!, true)
  )
  editor.render({
    isCompute: false,
    isLazy: false,
    isSetCursor: false,
    isSubmitHistory: false
  })
  expect(editor.getRange().getIsSelection()).toBe(true)
  expect(rangeRender).toHaveBeenCalled()
}

async function expectSvgSelection(editor: Draw) {
  editor.render({
    isCompute: false,
    isLazy: false,
    isSetCursor: false,
    isSubmitHistory: false
  })
  await new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  )
  const pageScene = editor.getPageList()[0].firstElementChild!.firstElementChild!
  const foreground = pageScene.children[5]
  const selectionRects = Array.from(foreground.querySelectorAll('rect')).filter(
    rect => rect.getAttribute('fill') === '#AECBFA'
  )
  expect(selectionRects.length).toBeGreaterThan(0)
  const textList = foreground.querySelectorAll('text')
  expect(textList.length).toBeGreaterThan(0)
  expect(
    selectionRects[0].compareDocumentPosition(textList[textList.length - 1]) &
      Node.DOCUMENT_POSITION_PRECEDING
  ).toBeTruthy()
}

afterEach(() => {
  draw?.destroy()
  draw = null
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('内嵌文字选区', () => {
  it('文本框文字拖动后显示选区', () => {
    const editor = createDraw([
      { value: 'body' },
      {
        type: ElementType.TEXT_BOX,
        id: 'box-1',
        value: '',
        width: 200,
        height: 100,
        textBox: { x: 200, y: 240 },
        valueList: Array.from('文本框文字', value => ({ value }))
      }
    ])
    dragText(editor.getTextBox().getLayoutById('box-1')!.positionList)
  })

  it('形状文字拖动后显示选区', () => {
    const editor = createDraw([
      { value: 'body' },
      {
        type: ElementType.SHAPE,
        id: 'shape-1',
        value: '',
        width: 200,
        height: 100,
        shape: {
          type: ShapeType.RECT,
          x: 200,
          y: 240,
          text: '形状文字'
        },
        valueList: Array.from('形状文字', value => ({ value }))
      }
    ])
    const layout = editor.getShape().getLayoutById('shape-1')!
    const [x, y] = layout.positionList[1].coordinate.leftTop
    editor.getShape().enterEdit(x + 1, y + 1, layout.pageNo)
    dragText(layout.positionList)
  })

  it('SVG 文本框选区保留在前景容器内', async () => {
    const editor = createDraw(
      [
        { value: 'body' },
        {
          type: ElementType.TEXT_BOX,
          id: 'box-1',
          value: '',
          width: 200,
          height: 100,
          textBox: { x: 200, y: 240 },
          valueList: Array.from('文本框文字', value => ({ value }))
        }
      ],
      { backend: BackendType.SVG }
    )
    editor.getTextBox().locationTextBox('box-1')
    editor.getRange().setRange(0, 2)
    await expectSvgSelection(editor)
  })

  it('SVG 形状选区保留在前景容器内', async () => {
    const editor = createDraw(
      [
        { value: 'body' },
        {
          type: ElementType.SHAPE,
          id: 'shape-1',
          value: '',
          width: 200,
          height: 100,
          shape: {
            type: ShapeType.RECT,
            x: 200,
            y: 240,
            text: '形状文字'
          },
          valueList: Array.from('形状文字', value => ({ value }))
        }
      ],
      { backend: BackendType.SVG }
    )
    const layout = editor.getShape().getLayoutById('shape-1')!
    const [x, y] = layout.positionList[1].coordinate.leftTop
    editor.getShape().enterEdit(x + 1, y + 1, layout.pageNo)
    editor.getRange().setRange(0, 2)
    await expectSvgSelection(editor)
  })
})
