import { afterEach, describe, expect, it, vi } from 'vitest'
import { Command } from '@/editor/core/command/Command'
import { CommandAdapt } from '@/editor/core/command/CommandAdapt'
import { Draw } from '@/editor/core/draw/Draw'
import { EventBus } from '@/editor/core/event/eventbus/EventBus'
import { Listener } from '@/editor/core/listener/Listener'
import { Override } from '@/editor/core/override/Override'
import { DisplayList } from '@/editor/core/render/model/DisplayList'
import { EditorMode } from '@/editor/dataset/enum/Editor'
import { ElementType } from '@/editor/dataset/enum/Element'
import { ShapeType } from '@/editor/dataset/enum/Shape'
import { IEditorOption } from '@/editor/interface/Editor'
import { IElement } from '@/editor/interface/Element'
import {
  formatElementList,
  getTextFromElementList,
  zipElementList
} from '@/editor/utils/element'
import { mergeOption } from '@/editor/utils/option'

function createDraw(data: IElement[], options: IEditorOption = {}) {
  const container = document.createElement('div')
  document.body.append(container)
  const editorOptions = mergeOption({
    width: 794,
    height: 1123,
    margins: [100, 120, 100, 120],
    ...options
  })
  formatElementList(data, {
    editorOptions,
    isForceCompensation: true
  })
  const draw = new Draw(
    container,
    editorOptions,
    {
      header: [{ value: '\n' }],
      main: data,
      footer: [{ value: '\n' }]
    },
    new Listener(),
    new EventBus(),
    new Override()
  )
  draw.render({ isLazy: false, isSubmitHistory: false })
  const command = new Command(new CommandAdapt(draw))
  return { draw, command }
}

function createShapeElement(attr: Partial<IElement> = {}): IElement {
  return {
    type: ElementType.SHAPE,
    id: 'shape-1',
    value: '',
    width: 160,
    height: 100,
    shape: {
      type: ShapeType.STAR_5,
      x: 200,
      y: 240,
      fillColor: '#ff0000',
      strokeColor: '#000000',
      strokeWidth: 2,
      text: 'star'
    },
    ...attr
  }
}

describe('形状', () => {
  let draw: Draw | null = null

  afterEach(() => {
    draw?.destroy()
    draw = null
    document.body.innerHTML = ''
  })

  it('锚点不占版面，序列化保留矢量属性', () => {
    draw = createDraw([{ value: 'body' }, createShapeElement()]).draw
    const main = draw.getOriginalMainElementList()
    const anchor = main.find(element => element.type === ElementType.SHAPE)!
    const index = main.indexOf(anchor)
    const rowElement = draw
      .getOriginalRowList()
      .flatMap(row => row.elementList)
      .find(element => element.type === ElementType.SHAPE)!
    expect(rowElement.metrics.width).toBe(0)
    expect(rowElement.metrics.height).toBe(0)
    const positions = draw.getPosition().getOriginalMainPositionList()
    expect(positions[index].coordinate).toBe(positions[index - 1].coordinate)

    const zipped = zipElementList([anchor], { extraPickAttrs: ['id'] })[0]
    expect(zipped.id).toBe('shape-1')
    expect(zipped.shape).toEqual(anchor.shape)
    expect(zipped.width).toBe(160)
    expect(zipped.height).toBe(100)
    expect(zipped.shape?.text).toBe('star')
    expect(zipped.valueList?.map(element => element.value).join('')).toBe(
      '​star'
    )
    expect(getTextFromElementList(main)).toContain('star')
  })

  it('支持默认插入、选中、属性更新和删除', () => {
    const context = createDraw([{ value: 'body' }])
    draw = context.draw
    draw.getRange().setRange(2, 2)
    const id = context.command.executeInsertShape({
      type: ShapeType.ROUND_RECT,
      text: '流程节点'
    })!
    expect(id).toBeTruthy()
    const layout = draw.getShape().getLayoutById(id)!
    expect(layout.element.shape?.type).toBe(ShapeType.ROUND_RECT)
    expect(layout.element.shape?.text).toBe('流程节点')
    expect(draw.getPosition().getPositionContext().isShapeObject).toBe(true)

    context.command.executeSetShapeProperties({
      id,
      x: 60,
      y: 80,
      width: 200,
      height: 90,
      fillColor: '#00ff00',
      dashArray: [6, 3],
      opacity: 2,
      fillOpacity: 0.4,
      strokeOpacity: -1,
      rotation: 45
    })
    const updated = draw.getShape().getLayoutById(id)!
    expect(updated.x).toBe(60)
    expect(updated.y).toBe(80)
    expect(updated.width).toBe(200)
    expect(updated.height).toBe(90)
    expect(updated.element.shape?.fillColor).toBe('#00ff00')
    expect(updated.element.shape?.dashArray).toEqual([6, 3])
    expect(updated.element.shape?.opacity).toBe(1)
    expect(updated.element.shape?.fillOpacity).toBe(0.4)
    expect(updated.element.shape?.strokeOpacity).toBe(0)
    expect(updated.element.shape?.rotation).toBe(45)

    context.command.executeDeleteShape()
    expect(draw.getShape().getLayoutById(id)).toBeNull()
    expect(
      draw
        .getOriginalMainElementList()
        .some(element => element.type === ElementType.SHAPE)
    ).toBe(false)
  })

  it('填充和边框透明度分别渲染且不影响文字', () => {
    const context = createDraw([createShapeElement()])
    draw = context.draw
    context.command.executeSetShapeProperties({
      id: 'shape-1',
      opacity: 0.8,
      fillOpacity: 0.5,
      strokeOpacity: 0.25
    })
    const displayList = new DisplayList()
    draw.getShape().render(displayList, 0)
    const operations = displayList.getOperations()
    const getAlphaBefore = (type: 'fill' | 'stroke' | 'fillText') => {
      const index = operations.findIndex(operation => operation.type === type)
      const operation = operations
        .slice(0, index)
        .findLast(
          item => item.type === 'set' && item.property === 'globalAlpha'
        )
      return operation?.type === 'set' ? operation.value : undefined
    }
    expect(getAlphaBefore('fill')).toBeCloseTo(0.4)
    expect(getAlphaBefore('stroke')).toBeCloseTo(0.2)
    expect(getAlphaBefore('fillText')).toBeCloseTo(0.8)
  })

  it('选框复用图片工具样式并显示旋转后的尺寸', () => {
    const context = createDraw([{ value: 'body' }])
    draw = context.draw
    draw.getRange().setRange(2, 2)
    const id = context.command.executeInsertShape({ type: ShapeType.RECT })!
    draw.getShapeTool().render()
    const tool = document.querySelector<HTMLElement>('.ce-shape-tool')!
    expect(tool.classList.contains('ce-resizer-selection')).toBe(true)
    expect(tool.querySelectorAll('.resizer-handle')).toHaveLength(8)
    const rotateHandle = tool.querySelector<HTMLElement>(
      '.resizer-rotate-handle'
    )!
    expect(rotateHandle.getAttribute('aria-label')).toBe('Rotate shape')
    expect(rotateHandle.style.top).toBe('-36px')
    expect(
      tool.querySelector<HTMLElement>('.resizer-handle')!.style.left
    ).toBe('-5px')
    const sizeText = tool.querySelector('.ce-resizer-size-view span')!
    expect(sizeText.textContent).toBe('120 × 80')

    context.command.executeSetShapeProperties({ id, rotation: 90 })
    draw.getShapeTool().render()
    expect(sizeText.textContent).toBe('80 × 120')
  })

  it('缩放和旋转手柄空操作不提交历史', () => {
    const context = createDraw([{ value: 'body' }])
    draw = context.draw
    draw.getRange().setRange(2, 2)
    context.command.executeInsertShape({ type: ShapeType.RECT })
    draw.getShapeTool().render()
    const submitHistory = vi.spyOn(draw, 'submitHistory')
    const addEventListener = vi.spyOn(document, 'addEventListener')
    const getMouseupListener = () =>
      addEventListener.mock.calls.findLast(call => call[0] === 'mouseup')?.[1] as EventListener
    const resizeHandle = document.querySelector<HTMLElement>(
      '.ce-shape-tool .resizer-handle'
    )!
    resizeHandle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    getMouseupListener()(new Event('mouseup'))

    const rotateHandle = document.querySelector<HTMLElement>(
      '.ce-shape-tool .resizer-rotate-handle'
    )!
    rotateHandle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    getMouseupListener()(new Event('mouseup'))
    expect(submitHistory).not.toHaveBeenCalled()
    addEventListener.mockRestore()
    submitHistory.mockRestore()
  })

  it('双击定位进入文字编辑，输入和换行不污染正文', () => {
    draw = createDraw([
      { value: 'body' },
      createShapeElement({ shape: { type: ShapeType.RECT, x: 200, y: 240 } })
    ]).draw
    const layout = draw.getShape().getLayoutById('shape-1')!
    draw
      .getShape()
      .enterEdit(layout.x + layout.width / 2, layout.y + 30, layout.pageNo)
    expect(draw.getPosition().getPositionContext().isShape).toBe(true)
    expect(draw.getPosition().getPositionContext().isShapeObject).toBeFalsy()

    draw.getCanvasEvent().input('中文')
    draw.getCanvasEvent().input('\n第二行')
    expect(layout.element.shape?.text).toBe('中文\n第二行')
    expect(layout.rowList).toHaveLength(2)
    expect(layout.valueList.map(element => element.value).join('')).toBe(
      '​中文​第二行'
    )
    expect(
      draw
        .getOriginalMainElementList()
        .filter(element => element.type !== ElementType.SHAPE)
        .map(element => element.value)
        .join('')
    ).toBe('​body')

    draw.getCanvasEvent().keydown(
      new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    )
    expect(draw.getPosition().getPositionContext().isShapeObject).toBe(true)
    draw.getCanvasEvent().keydown(
      new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    )
    expect(draw.getPosition().getPositionContext().isShape).toBeFalsy()
    expect(draw.getPosition().getPositionContext().isShapeObject).toBeFalsy()
  })

  it('编辑形状文字时禁止插入脚注和文本框', () => {
    const context = createDraw([createShapeElement()])
    draw = context.draw
    const { command } = context
    command.executeLocationShape('shape-1', { isSelectObject: false })
    const value = [{ value: '注释' }]
    expect(command.executeInsertFootnote({ value })).toBeNull()
    expect(command.executeInsertTextBox({ value })).toBeNull()
  })

  it('移动旋转复用文字排版，改宽度后重新换行', () => {
    draw = createDraw([createShapeElement()]).draw
    const layout = draw.getShape().getLayoutById('shape-1')!
    const rowList = layout.rowList
    const localPositionList = layout.localPositionList
    const positionList = layout.positionList
    draw.getShape().refreshLayout(layout)
    expect(layout.positionList).toBe(positionList)

    layout.element.shape!.x! += 20
    layout.element.shape!.rotation = 45
    draw.getShape().refreshLayout(layout)
    expect(layout.rowList).toBe(rowList)
    expect(layout.localPositionList).toBe(localPositionList)
    expect(layout.positionList).not.toBe(positionList)

    layout.element.width = 220
    draw.getShape().refreshLayout(layout)
    expect(layout.rowList).not.toBe(rowList)
    expect(layout.localPositionList).not.toBe(localPositionList)
  })

  it('文字属性与内嵌元素列表保持同步', () => {
    const context = createDraw([createShapeElement()])
    draw = context.draw
    context.command.executeSetShapeProperties({
      id: 'shape-1',
      text: '同步文字',
      textColor: '#123456',
      fontSize: 20
    })
    const layout = draw.getShape().getLayoutById('shape-1')!
    expect(layout.element.shape?.text).toBe('同步文字')
    expect(layout.element.shape?.textColor).toBe('#123456')
    expect(layout.element.shape?.fontSize).toBe(20)
    expect(layout.element.shape?.fillColor).toBe('#ff0000')
    expect(layout.element.shape?.strokeColor).toBe('#000000')
    expect(layout.valueList.map(element => element.value).join('')).toBe(
      '​同步文字'
    )
    layout.valueList.forEach(element => {
      expect(element.color).toBe('#123456')
      expect(element.size).toBe(20)
    })

    context.command.executeLocationShape('shape-1', { isSelectObject: false })
    expect(draw.getPosition().getPositionContext().isShape).toBe(true)
    expect(draw.getElementList()).toBe(layout.valueList)
    expect(draw.getPosition().getPositionList()).toBe(layout.positionList)
  })

  it('插入、修改和删除均支持撤销重做', () => {
    const context = createDraw([{ value: 'body' }])
    draw = context.draw
    draw.getRange().setRange(2, 2)
    draw.render({ curIndex: 2, isSubmitHistory: true, isLazy: false })
    const id = context.command.executeInsertShape({
      type: ShapeType.RECT,
      fillColor: '#ff0000'
    })!
    expect(draw.getShape().getLayoutById(id)).not.toBeNull()
    context.command.executeUndo()
    expect(draw.getShape().getLayoutById(id)).toBeNull()
    context.command.executeRedo()
    expect(draw.getShape().getLayoutById(id)).not.toBeNull()

    context.command.executeSetShapeProperties({ id, fillColor: '#00ff00' })
    expect(draw.getShape().getLayoutById(id)?.element.shape?.fillColor).toBe(
      '#00ff00'
    )
    context.command.executeUndo()
    expect(draw.getShape().getLayoutById(id)?.element.shape?.fillColor).toBe(
      '#ff0000'
    )
    context.command.executeRedo()
    expect(draw.getShape().getLayoutById(id)?.element.shape?.fillColor).toBe(
      '#00ff00'
    )

    context.command.executeLocationShape(id)
    context.command.executeDeleteShape()
    expect(draw.getShape().getLayoutById(id)).toBeNull()
    context.command.executeUndo()
    expect(draw.getShape().getLayoutById(id)).not.toBeNull()
  })

  it('自定义形状属性随文档保存并支持更新', () => {
    const context = createDraw([{ value: 'body' }])
    draw = context.draw
    draw.getShape().registerShapeList([
      {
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
    ])
    draw.getRange().setRange(2, 2)
    const id = context.command.executeInsertShape({
      type: 'ticket',
      properties: { notch: 12 }
    })!
    const element = draw.getShape().getLayoutById(id)!.element
    expect(element.shape?.properties).toEqual({ notch: 12 })
    expect(zipElementList([element], { extraPickAttrs: ['id'] })[0].shape)
      .toEqual(element.shape)

    context.command.executeSetShapeProperties({
      id,
      properties: { notch: 24 }
    })
    expect(element.shape?.properties).toEqual({ notch: 24 })
  })

  it('只读模式禁止创建和修改', () => {
    const context = createDraw([createShapeElement()], {
      mode: EditorMode.READONLY
    })
    draw = context.draw
    expect(context.command.executeStartShape(ShapeType.RECT)).toBe(false)
    expect(
      context.command.executeInsertShape({ type: ShapeType.RECT })
    ).toBeNull()
    context.command.executeSetShapeProperties({
      id: 'shape-1',
      fillColor: '#00ff00'
    })
    expect(draw.getShape().getLayoutById('shape-1')?.element.shape?.fillColor)
      .toBe('#ff0000')
  })

  it('命中支持旋转，且后绘制形状优先', () => {
    draw = createDraw([
      { value: 'body' },
      createShapeElement(),
      createShapeElement({ id: 'shape-2' })
    ]).draw
    const result = draw.getShape().getPositionByXY(280, 290, 0)!
    expect(result.isShapeObject).toBe(true)
    expect(draw.getOriginalMainElementList()[result.index].id).toBe('shape-2')

    draw.getShape().getLayoutById('shape-1')!.element.hide = true
    const layout = draw.getShape().getLayoutById('shape-2')!
    layout.element.shape!.rotation = 90
    draw.getShape().refreshLayout(layout)
    expect(draw.getShape().getPositionByXY(160, 290, 0)).toBeNull()
    expect(
      draw.getShape().getPositionByXY(280, 215, 0)?.isShapeObject
    ).toBe(true)
  })
})
