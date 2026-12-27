import { EDITOR_PREFIX } from '../../../dataset/constant/Editor'
import {
  defaultTextBoxAttr,
  TEXT_BOX_BORDER_SIZE,
  TEXT_BOX_MIN_SIZE
} from '../../../dataset/constant/TextBox'
import { EditorMode } from '../../../dataset/enum/Editor'
import { DeepRequired } from '../../../interface/Common'
import { IEditorOption } from '../../../interface/Editor'
import { clamp } from '../../../utils'
import { Draw } from '../Draw'
import { ITextBoxLayout } from './TextBox'

// 判定为拖动的位移阈值（未缩放单位）
const DRAG_THRESHOLD = 1

/** 文本框选中框：编辑态可拖动边框调整位置，选中态可拖动内容区及缩放 */
export class TextBoxTool {
  private draw: Draw
  private options: DeepRequired<IEditorOption>
  private tool: HTMLDivElement
  private borderList: HTMLDivElement[]
  private body: HTMLDivElement
  private handleList: HTMLDivElement[]
  private layout: ITextBoxLayout | null

  constructor(draw: Draw) {
    this.draw = draw
    this.options = draw.getOptions()
    this.tool = document.createElement('div')
    this.tool.classList.add(`${EDITOR_PREFIX}-text-box-tool`)
    this.tool.style.display = 'none'
    // 边框：拖动调整位置
    this.borderList = []
    for (let i = 0; i < 4; i++) {
      const border = document.createElement('div')
      border.classList.add(`${EDITOR_PREFIX}-text-box-tool__border`)
      border.onmousedown = evt => this._startMove(evt, false)
      this.tool.append(border)
      this.borderList.push(border)
    }
    // 内容区：选中态下拖动调整位置，单击进入编辑
    this.body = document.createElement('div')
    this.body.classList.add(`${EDITOR_PREFIX}-text-box-tool__body`)
    this.body.onmousedown = evt => this._startMove(evt, true)
    this.tool.append(this.body)
    // 缩放手柄：0 左上 1 上 2 右上 3 右 4 右下 5 下 6 左下 7 左
    this.handleList = []
    for (let i = 0; i < 8; i++) {
      const handle = document.createElement('div')
      handle.classList.add('text-box-handle', `handle-${i}`)
      handle.style.background = this.options.resizerColor
      handle.onmousedown = evt => this._startResize(evt, i)
      this.tool.append(handle)
      this.handleList.push(handle)
    }
    draw.getContainer().append(this.tool)
    this.layout = null
  }

  public dispose() {
    // 未展示时无需处理
    if (!this.layout) return
    this.tool.style.display = 'none'
    this.body.classList.remove('is-active')
    this.layout = null
  }

  // 编辑态展示边框，选中态额外展示缩放手柄
  public render() {
    const draw = this.draw
    const positionContext = draw.getPosition().getPositionContext()
    const layout =
      positionContext.isTextBox || positionContext.isTextBoxObject
        ? draw
            .getTextBox()
            .getLayoutByContext(draw.getOriginalElementList(), positionContext)
        : null
    if (
      !layout ||
      draw.isReadonly() ||
      draw.getMode() === EditorMode.FORM ||
      !draw.getZone().isMainActive()
    ) {
      this.dispose()
      return
    }
    this.layout = layout
    const { scale } = this.options
    const { x: preX, y: preY } = draw.getPageOffset(layout.pageNo)
    this.tool.style.left = `${layout.x + preX}px`
    this.tool.style.top = `${layout.y + preY}px`
    this.tool.style.width = `${layout.width}px`
    this.tool.style.height = `${layout.height}px`
    this.tool.style.borderColor = this.options.resizerColor
    // 边框拖拽区域沿边线居中
    const borderSize =
      Math.max(
        layout.element.textBox?.borderWidth ?? defaultTextBoxAttr.borderWidth,
        TEXT_BOX_BORDER_SIZE
      ) * scale
    const { width, height } = layout
    const [topBorder, rightBorder, bottomBorder, leftBorder] = this.borderList
    topBorder.style.left = `${-borderSize / 2}px`
    topBorder.style.top = `${-borderSize / 2}px`
    topBorder.style.width = `${width + borderSize}px`
    topBorder.style.height = `${borderSize}px`
    rightBorder.style.left = `${width - borderSize / 2}px`
    rightBorder.style.top = `${-borderSize / 2}px`
    rightBorder.style.width = `${borderSize}px`
    rightBorder.style.height = `${height + borderSize}px`
    bottomBorder.style.left = `${-borderSize / 2}px`
    bottomBorder.style.top = `${height - borderSize / 2}px`
    bottomBorder.style.width = `${width + borderSize}px`
    bottomBorder.style.height = `${borderSize}px`
    leftBorder.style.left = `${-borderSize / 2}px`
    leftBorder.style.top = `${-borderSize / 2}px`
    leftBorder.style.width = `${borderSize}px`
    leftBorder.style.height = `${height + borderSize}px`
    // 选中态内容区可拖动，并展示缩放手柄
    const isObjectActive = !!positionContext.isTextBoxObject
    this.body.classList.toggle('is-active', isObjectActive)
    this.handleList.forEach(handle => {
      handle.style.display = isObjectActive ? 'block' : 'none'
    })
    this.tool.style.display = 'block'
  }

  // 点击文本框边框（画布）时开始拖动
  public startMove(evt: MouseEvent) {
    // 画布点击时上下文刚切换，先同步工具位置
    this.render()
    this._startMove(evt, false)
  }

  // 拖动边框或选中态的内容区调整位置；isClickToEdit 时未发生位移则进入编辑
  private _startMove(evt: MouseEvent, isClickToEdit: boolean) {
    const layout = this.layout
    if (!layout || this.draw.isReadonly()) return
    evt.preventDefault()
    const element = layout.element
    const textBox = (element.textBox = element.textBox || {})
    const { scale } = this.options
    const startClientX = evt.clientX
    const startClientY = evt.clientY
    const startX = layout.x / scale
    const startY = layout.y / scale
    const width = element.width || defaultTextBoxAttr.width
    const height = element.height || defaultTextBoxAttr.height
    const sourcePageNo = layout.pageNo
    let isMoved = false
    document.body.style.cursor = 'move'
    const mousemoveFn = (evt: MouseEvent) => {
      const dx = (evt.clientX - startClientX) / scale
      const dy = (evt.clientY - startClientY) / scale
      if (
        !isMoved &&
        Math.abs(dx) < DRAG_THRESHOLD &&
        Math.abs(dy) < DRAG_THRESHOLD
      ) {
        return
      }
      isMoved = true
      const pageNo = this._getPageNoByClientPoint(evt.clientX, evt.clientY)
      // 坐标为页内相对值，随目标页尺寸钳制
      const { width: pageWidth, height: pageHeight } =
        this.draw.getPageSize(pageNo)
      textBox.x = clamp(startX + dx, 0, pageWidth / scale - width)
      textBox.y = clamp(startY + dy, 0, pageHeight / scale - height)
      layout.pageNo = pageNo
      this._refresh()
    }
    document.addEventListener('mousemove', mousemoveFn)
    document.addEventListener(
      'mouseup',
      evt => {
        document.removeEventListener('mousemove', mousemoveFn)
        document.body.style.cursor = ''
        if (!isMoved) {
          if (isClickToEdit) {
            this._enterEdit(evt.clientX, evt.clientY)
          } else {
            // 编辑态单击边框：选中文本框本身
            this.draw
              .getTextBox()
              .locationTextBox(layout.id, { isSelectObject: true })
          }
          return
        }
        this._commitMove(layout, sourcePageNo)
      },
      {
        once: true
      }
    )
  }

  // 拖动缩放手柄调整尺寸
  private _startResize(evt: MouseEvent, handleIndex: number) {
    const layout = this.layout
    if (!layout || this.draw.isReadonly()) return
    evt.preventDefault()
    const element = layout.element
    const textBox = (element.textBox = element.textBox || {})
    const { scale } = this.options
    const startClientX = evt.clientX
    const startClientY = evt.clientY
    const startRect = {
      x: layout.x / scale,
      y: layout.y / scale,
      width: element.width || defaultTextBoxAttr.width,
      height: element.height || defaultTextBoxAttr.height
    }
    // 左侧/上侧手柄同步移动坐标
    const isWest = handleIndex === 0 || handleIndex === 6 || handleIndex === 7
    const isNorth = handleIndex === 0 || handleIndex === 1 || handleIndex === 2
    const isEast = handleIndex === 2 || handleIndex === 3 || handleIndex === 4
    const isSouth = handleIndex === 4 || handleIndex === 5 || handleIndex === 6
    const cursor = window.getComputedStyle(evt.target as Element).cursor
    document.body.style.cursor = cursor
    const mousemoveFn = (evt: MouseEvent) => {
      const dx = (evt.clientX - startClientX) / scale
      const dy = (evt.clientY - startClientY) / scale
      const rect = { ...startRect }
      if (isWest) {
        rect.x += dx
        rect.width -= dx
      } else if (isEast) {
        rect.width += dx
      }
      if (isNorth) {
        rect.y += dy
        rect.height -= dy
      } else if (isSouth) {
        rect.height += dy
      }
      // 最小尺寸约束：反向拖动越过对边时停在对边
      if (rect.width < TEXT_BOX_MIN_SIZE) {
        if (isWest) {
          rect.x = startRect.x + startRect.width - TEXT_BOX_MIN_SIZE
        }
        rect.width = TEXT_BOX_MIN_SIZE
      }
      if (rect.height < TEXT_BOX_MIN_SIZE) {
        if (isNorth) {
          rect.y = startRect.y + startRect.height - TEXT_BOX_MIN_SIZE
        }
        rect.height = TEXT_BOX_MIN_SIZE
      }
      element.width = rect.width
      element.height = rect.height
      textBox.x = rect.x
      textBox.y = rect.y
      this._refresh()
    }
    document.addEventListener('mousemove', mousemoveFn)
    document.addEventListener(
      'mouseup',
      () => {
        document.removeEventListener('mousemove', mousemoveFn)
        document.body.style.cursor = ''
        this._commit()
      },
      {
        once: true
      }
    )
  }

  // 选中态单击内容区：定位光标进入编辑
  private _enterEdit(clientX: number, clientY: number) {
    const layout = this.layout
    if (!layout) return
    const rect = this.draw.getPage(layout.pageNo).getBoundingClientRect()
    const position = this.draw.getPosition()
    const positionResult = position.adjustPositionContext({
      x: clientX - rect.left,
      y: clientY - rect.top,
      pageNo: layout.pageNo
    })
    if (!positionResult || !positionResult.isTextBox) return
    const curIndex = positionResult.textBoxValueIndex!
    this.draw.getRange().setRange(curIndex, curIndex)
    position.setCursorPosition(position.getPositionList()[curIndex])
    this.draw.render({
      curIndex,
      isCompute: false,
      isSubmitHistory: false
    })
  }

  // 实时更新几何信息并重绘（不提交历史）
  private _refresh() {
    if (!this.layout) return
    this.draw.getTextBox().refreshLayout(this.layout)
    this.draw.render({
      isCompute: false,
      isSubmitHistory: false,
      isSetCursor: false
    })
  }

  // 拖动结束提交历史；跨页时把锚点移动到目标页
  private _commitMove(layout: ITextBoxLayout, sourcePageNo: number) {
    const { scale } = this.options
    let isCompute = false
    if (layout.pageNo !== sourcePageNo) {
      const { element } = layout
      const { x, y } = element.textBox!
      const targetIndex = this.draw
        .getTextBox()
        .moveAnchor(
          layout,
          (x! + element.width! / 2) * scale,
          (y! + element.height! / 2) * scale,
          layout.pageNo
        )
      if (targetIndex === null) {
        // 目标页无法定位段落：回到原页
        const { width: pageWidth, height: pageHeight } =
          this.draw.getPageSize(sourcePageNo)
        element.textBox!.x = clamp(x!, 0, pageWidth / scale - element.width!)
        element.textBox!.y = clamp(y!, 0, pageHeight / scale - element.height!)
        layout.pageNo = sourcePageNo
      } else {
        isCompute = true
        const positionContext = this.draw.getPosition().getPositionContext()
        this.draw
          .getPosition()
          .setPositionContext({ ...positionContext, index: targetIndex })
      }
      this.draw.getTextBox().refreshLayout(layout)
    }
    this._commit(isCompute)
  }

  private _commit(isCompute = false) {
    // 重新定位到当前选区：编辑态为文本框内容下标，选中态为锚点下标（光标不展示）
    const { startIndex } = this.draw.getRange().getRange()
    this.draw.render({
      curIndex: startIndex,
      isSetCursor: true,
      isCompute,
      isSubmitHistory: true
    })
  }

  // 根据屏幕坐标定位页码：优先命中所在页，否则取最近页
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
