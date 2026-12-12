import { EDITOR_PREFIX } from '../../../../dataset/constant/Editor'
import { SHAPE_MIN_SIZE } from '../../../../dataset/constant/Shape'
import { EditorMode, EditorZone } from '../../../../dataset/enum/Editor'
import type { DeepRequired } from '../../../../interface/Common'
import type { IEditorOption } from '../../../../interface/Editor'
import { clamp } from '../../../../utils'
import { getIsShapeInFlow } from '../../../../utils/element'
import { getRotatedRectSize } from '../../../../utils/image'
import { Draw } from '../../Draw'
import type { IShapeLayout } from './ShapeParticle'

const DRAG_THRESHOLD = 1
const NORMAL_SHAPE_MIN_SIZE = 8

/** 形状选中框、拖曳创建、移动、八向缩放和旋转交互。 */
export class ShapeTool {
  private draw: Draw
  private options: DeepRequired<IEditorOption>
  private tool: HTMLDivElement
  private body: HTMLDivElement
  private rotateHandle: HTMLDivElement
  private handleList: HTMLDivElement[]
  private sizeView: HTMLDivElement
  private sizeText: HTMLSpanElement
  private layout: IShapeLayout | null

  constructor(draw: Draw) {
    this.draw = draw
    this.options = draw.getOptions()
    this.tool = document.createElement('div')
    this.tool.classList.add(
      `${EDITOR_PREFIX}-shape-tool`,
      `${EDITOR_PREFIX}-resizer-selection`
    )
    this.tool.style.display = 'none'
    this.body = document.createElement('div')
    this.body.classList.add(`${EDITOR_PREFIX}-shape-tool__body`)
    this.body.onmousedown = evt => this._startMove(evt)
    this.body.ondblclick = evt => {
      const layout = this.layout
      if (!layout || this.draw.isReadonly() || this.draw.isDisabled()) return
      evt.preventDefault()
      evt.stopPropagation()
      const point = this._getPagePoint(evt.clientX, evt.clientY)
      this.draw.getShape().enterEdit(point.x, point.y, point.pageNo)
    }
    this.tool.append(this.body)
    this.rotateHandle = document.createElement('div')
    this.rotateHandle.classList.add('resizer-rotate-handle')
    this.rotateHandle.setAttribute('aria-label', 'Rotate shape')
    this.rotateHandle.onmousedown = evt => this._startRotate(evt)
    this.tool.append(this.rotateHandle)
    this.handleList = []
    for (let i = 0; i < 8; i++) {
      const handle = document.createElement('div')
      handle.classList.add('resizer-handle', `handle-${i}`)
      handle.style.background = this.options.resizerColor
      handle.onmousedown = evt => this._startResize(evt, i)
      this.tool.append(handle)
      this.handleList.push(handle)
    }
    this.sizeView = document.createElement('div')
    this.sizeView.classList.add(`${EDITOR_PREFIX}-resizer-size-view`)
    this.sizeText = document.createElement('span')
    this.sizeView.append(this.sizeText)
    this.tool.append(this.sizeView)
    draw.getContainer().append(this.tool)
    this.layout = null
  }

  public dispose() {
    if (!this.layout) return
    this.tool.style.display = 'none'
    this.layout = null
  }

  public destroy() {
    this.dispose()
    this.tool.remove()
  }

  public render() {
    const draw = this.draw
    const context = draw.getPosition().getPositionContext()
    const isEditing = !!context.isShape
    const layout =
      context.isShape || context.isShapeObject
        ? draw
            .getShape()
            .getLayoutByContext(draw.getOriginalElementList(), context)
        : null
    if (
      !layout ||
      draw.isReadonly() ||
      draw.getMode() === EditorMode.FORM ||
      !draw.getZone().isMainActive() ||
      draw.getShape().getIsShapeDrawing()
    ) {
      this.dispose()
      return
    }
    this.layout = layout
    const { scale, resizerSize: handleSize } = this.options
    const { x: preX, y: preY } = draw.getPageOffset(layout.pageNo)
    this.tool.style.left = `${layout.x + preX}px`
    this.tool.style.top = `${layout.y + preY}px`
    this.tool.style.width = `${layout.width}px`
    this.tool.style.height = `${layout.height}px`
    this.tool.style.borderColor = this.options.resizerColor
    this.tool.style.borderWidth = `${scale}px`
    const rotation = layout.element.shape?.rotation || 0
    this.tool.style.transform = `rotate(${rotation}deg)`
    this.rotateHandle.style.left = `${layout.width / 2 - 10}px`
    this.rotateHandle.style.top = '-36px'
    this.rotateHandle.style.transform = `scale(${scale})`
    this.body.classList.toggle('is-active', !isEditing)
    this.rotateHandle.style.display = isEditing ? 'none' : 'block'
    this.handleList.forEach((handle, i) => {
      const left =
        i === 0 || i === 6 || i === 7
          ? -handleSize
          : i === 1 || i === 5
            ? layout.width / 2
            : layout.width - handleSize
      const top =
        i === 0 || i === 1 || i === 2
          ? -handleSize
          : i === 3 || i === 7
            ? layout.height / 2 - handleSize
            : layout.height - handleSize
      handle.style.left = `${left}px`
      handle.style.top = `${top}px`
      handle.style.transform = `scale(${scale})`
      handle.style.display = isEditing ? 'none' : 'block'
    })
    this.sizeView.style.display = isEditing ? 'none' : 'flex'
    const rotatedSize = getRotatedRectSize(
      layout.width,
      layout.height,
      rotation
    )
    this.sizeText.textContent = `${Math.round(rotatedSize.width)} × ${Math.round(
      rotatedSize.height
    )}`
    this.tool.style.display = 'block'
  }

  public startCreate(
    evt: MouseEvent,
    x: number,
    y: number,
    pageNo: number
  ): boolean {
    const shapeManager = this.draw.getShape()
    if (
      !shapeManager.getIsShapeDrawing() ||
      this.draw.isReadonly() ||
      this.draw.isDisabled()
    ) {
      return false
    }
    evt.preventDefault()
    this.draw.setPageNo(pageNo)
    this.draw.getZone().setZone(EditorZone.MAIN)
    const position = this.draw.getPosition()
    const result = position.adjustPositionContext({ x, y, pageNo })
    if (
      !result ||
      result.isTable ||
      result.isFootnote ||
      result.isTextBox ||
      result.isTextBoxObject ||
      result.isShape ||
      result.isShapeObject
    ) {
      shapeManager.cancelShape()
      return true
    }
    const index = Math.max(result.index, 0)
    position.setPositionContext({ isTable: false, index })
    this.draw.getRange().setRange(index, index)
    position.setCursorPosition(
      position.getOriginalMainPositionList()[index] || null
    )
    shapeManager.beginShape(x, y, pageNo)
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false,
      isSetCursor: false
    })
    document.body.style.cursor = 'crosshair'
    const mousemoveFn = (moveEvent: MouseEvent) => {
      const point = this._getPagePoint(moveEvent.clientX, moveEvent.clientY)
      if (point.pageNo !== pageNo) return
      shapeManager.updateShape(point.x, point.y, moveEvent.shiftKey)
    }
    document.addEventListener('mousemove', mousemoveFn)
    document.addEventListener(
      'mouseup',
      () => {
        document.removeEventListener('mousemove', mousemoveFn)
        document.body.style.cursor = ''
        shapeManager.finishShape()
      },
      { once: true }
    )
    return true
  }

  public startMove(evt: MouseEvent) {
    this.render()
    // 行内形状随文字排版，不支持自由拖动
    if (this.layout && getIsShapeInFlow(this.layout.element)) return
    this._startMove(evt)
  }

  private _startMove(evt: MouseEvent) {
    const layout = this.layout
    if (!layout || this.draw.isReadonly() || this.draw.isDisabled()) return
    evt.preventDefault()
    evt.stopPropagation()
    const shape = layout.element.shape!
    const { scale } = this.options
    const startClientX = evt.clientX
    const startClientY = evt.clientY
    const startX = layout.x / scale
    const startY = layout.y / scale
    const width = layout.element.width || SHAPE_MIN_SIZE
    const height = layout.element.height || SHAPE_MIN_SIZE
    const sourcePageNo = layout.pageNo
    let isMoved = false
    document.body.style.cursor = 'move'
    const mousemoveFn = (moveEvent: MouseEvent) => {
      const dx = (moveEvent.clientX - startClientX) / scale
      const dy = (moveEvent.clientY - startClientY) / scale
      if (
        !isMoved &&
        Math.abs(dx) < DRAG_THRESHOLD &&
        Math.abs(dy) < DRAG_THRESHOLD
      ) {
        return
      }
      isMoved = true
      const pageNo = this._getPageNoByClientPoint(
        moveEvent.clientX,
        moveEvent.clientY
      )
      const { width: pageWidth, height: pageHeight } =
        this.draw.getPageSize(pageNo)
      shape.x = clamp(startX + dx, 0, Math.max(pageWidth / scale - width, 0))
      shape.y = clamp(startY + dy, 0, Math.max(pageHeight / scale - height, 0))
      layout.pageNo = pageNo
      this._refresh()
    }
    document.addEventListener('mousemove', mousemoveFn)
    document.addEventListener(
      'mouseup',
      () => {
        document.removeEventListener('mousemove', mousemoveFn)
        document.body.style.cursor = ''
        // 浮动对象不显示光标，但仍需聚焦光标代理接收 Delete 等按键
        this.draw.getCursor().focus()
        if (isMoved) this._commitMove(layout, sourcePageNo)
      },
      { once: true }
    )
  }

  private _startResize(evt: MouseEvent, handleIndex: number) {
    const layout = this.layout
    if (!layout || this.draw.isReadonly() || this.draw.isDisabled()) return
    evt.preventDefault()
    evt.stopPropagation()
    const { element } = layout
    const shape = element.shape!
    const { scale } = this.options
    const startClientX = evt.clientX
    const startClientY = evt.clientY
    const startRect = {
      x: layout.x / scale,
      y: layout.y / scale,
      width: element.width || SHAPE_MIN_SIZE,
      height: element.height || SHAPE_MIN_SIZE
    }
    const startCenter = {
      x: startRect.x + startRect.width / 2,
      y: startRect.y + startRect.height / 2
    }
    const rotation = ((shape.rotation || 0) * Math.PI) / 180
    const cos = Math.cos(rotation)
    const sin = Math.sin(rotation)
    const isWest = handleIndex === 0 || handleIndex === 6 || handleIndex === 7
    const isNorth = handleIndex === 0 || handleIndex === 1 || handleIndex === 2
    const isEast = handleIndex === 2 || handleIndex === 3 || handleIndex === 4
    const isSouth = handleIndex === 4 || handleIndex === 5 || handleIndex === 6
    const isLine = this.draw.getShape().isLineShape(shape.type)
    const minSize = isLine ? SHAPE_MIN_SIZE : NORMAL_SHAPE_MIN_SIZE
    const cursor = window.getComputedStyle(evt.target as Element).cursor
    document.body.style.cursor = cursor
    const mousemoveFn = (moveEvent: MouseEvent) => {
      const screenDx = (moveEvent.clientX - startClientX) / scale
      const screenDy = (moveEvent.clientY - startClientY) / scale
      const dx = screenDx * cos + screenDy * sin
      const dy = -screenDx * sin + screenDy * cos
      let width = startRect.width
      let height = startRect.height
      let centerOffsetX = 0
      let centerOffsetY = 0
      if (isWest) {
        width -= dx
        centerOffsetX = dx / 2
      } else if (isEast) {
        width += dx
        centerOffsetX = dx / 2
      }
      if (isNorth) {
        height -= dy
        centerOffsetY = dy / 2
      } else if (isSouth) {
        height += dy
        centerOffsetY = dy / 2
      }
      if (moveEvent.shiftKey && !isLine && isWest !== isEast) {
        const ratio = startRect.width / Math.max(startRect.height, 1)
        if (isNorth || isSouth) {
          width = Math.max(height * ratio, minSize)
        } else {
          height = Math.max(width / ratio, minSize)
        }
      }
      if (width < minSize) {
        if (isWest) {
          centerOffsetX = (startRect.width - minSize) / 2
        } else if (isEast) {
          centerOffsetX = -(startRect.width - minSize) / 2
        }
        width = minSize
      }
      if (height < minSize) {
        if (isNorth) {
          centerOffsetY = (startRect.height - minSize) / 2
        } else if (isSouth) {
          centerOffsetY = -(startRect.height - minSize) / 2
        }
        height = minSize
      }
      const centerX = startCenter.x + centerOffsetX * cos - centerOffsetY * sin
      const centerY = startCenter.y + centerOffsetX * sin + centerOffsetY * cos
      element.width = width
      element.height = height
      shape.x = centerX - width / 2
      shape.y = centerY - height / 2
      this._refresh()
    }
    document.addEventListener('mousemove', mousemoveFn)
    document.addEventListener(
      'mouseup',
      () => {
        document.removeEventListener('mousemove', mousemoveFn)
        document.body.style.cursor = ''
        if (
          element.width !== startRect.width ||
          element.height !== startRect.height ||
          shape.x !== startRect.x ||
          shape.y !== startRect.y
        ) {
          this._commit(getIsShapeInFlow(element))
        }
      },
      { once: true }
    )
  }

  private _startRotate(evt: MouseEvent) {
    const layout = this.layout
    if (!layout || this.draw.isReadonly() || this.draw.isDisabled()) return
    evt.preventDefault()
    evt.stopPropagation()
    const pageRect = this.draw.getPage(layout.pageNo).getBoundingClientRect()
    const center = {
      x: pageRect.left + layout.x + layout.width / 2,
      y: pageRect.top + layout.y + layout.height / 2
    }
    const startAngle = Math.atan2(
      evt.clientY - center.y,
      evt.clientX - center.x
    )
    const startRotation = layout.element.shape?.rotation || 0
    document.body.style.cursor = 'grab'
    const mousemoveFn = (moveEvent: MouseEvent) => {
      const angle = Math.atan2(
        moveEvent.clientY - center.y,
        moveEvent.clientX - center.x
      )
      let rotation = startRotation + ((angle - startAngle) * 180) / Math.PI
      if (moveEvent.shiftKey) rotation = Math.round(rotation / 15) * 15
      layout.element.shape!.rotation = ((rotation % 360) + 360) % 360
      this._refresh()
    }
    document.addEventListener('mousemove', mousemoveFn)
    document.addEventListener(
      'mouseup',
      () => {
        document.removeEventListener('mousemove', mousemoveFn)
        document.body.style.cursor = ''
        if ((layout.element.shape!.rotation || 0) !== startRotation) {
          this._commit(getIsShapeInFlow(layout.element))
        }
      },
      { once: true }
    )
  }

  private _refresh() {
    if (!this.layout) return
    this.draw.getShape().refreshLayout(this.layout)
    // 行内形状尺寸变化影响文字排版，需实时重算
    const isCompute = getIsShapeInFlow(this.layout.element)
    this.draw.render({
      isCompute,
      isSubmitHistory: false,
      isSetCursor: false
    })
  }

  private _commitMove(layout: IShapeLayout, sourcePageNo: number) {
    const { scale } = this.options
    let isCompute = false
    if (layout.pageNo !== sourcePageNo) {
      const { element } = layout
      const { x, y } = element.shape!
      const targetIndex = this.draw
        .getShape()
        .moveAnchor(
          layout,
          (x! + element.width! / 2) * scale,
          (y! + element.height! / 2) * scale,
          layout.pageNo
        )
      if (targetIndex === null) {
        const { width: pageWidth, height: pageHeight } =
          this.draw.getPageSize(sourcePageNo)
        element.shape!.x = clamp(
          x!,
          0,
          Math.max(pageWidth / scale - element.width!, 0)
        )
        element.shape!.y = clamp(
          y!,
          0,
          Math.max(pageHeight / scale - element.height!, 0)
        )
        layout.pageNo = sourcePageNo
      } else {
        isCompute = true
        const context = this.draw.getPosition().getPositionContext()
        this.draw
          .getPosition()
          .setPositionContext({ ...context, index: targetIndex })
      }
      this.draw.getShape().refreshLayout(layout)
    }
    this._commit(isCompute)
  }

  private _commit(isCompute = false) {
    const { startIndex } = this.draw.getRange().getRange()
    this.draw.render({
      curIndex: startIndex,
      isSetCursor: true,
      isCompute,
      isSubmitHistory: true
    })
  }

  private _getPagePoint(clientX: number, clientY: number) {
    const pageNo = this._getPageNoByClientPoint(clientX, clientY)
    const rect = this.draw.getPage(pageNo).getBoundingClientRect()
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
      pageNo
    }
  }

  private _getPageNoByClientPoint(clientX: number, clientY: number) {
    const pageList = this.draw.getPageList()
    let nearestPageNo = 0
    let minDistance = Infinity
    for (let i = 0; i < pageList.length; i++) {
      const rect = pageList[i].getBoundingClientRect()
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return i
      }
      const distanceX = Math.max(rect.left - clientX, clientX - rect.right, 0)
      const distanceY = Math.max(rect.top - clientY, clientY - rect.bottom, 0)
      const distance = distanceX * distanceX + distanceY * distanceY
      if (distance < minDistance) {
        minDistance = distance
        nearestPageNo = i
      }
    }
    return nearestPageNo
  }
}
