import { DeepRequired } from '../../../interface/Common'
import { IEditorOption } from '../../../interface/Editor'
import { IGraffitiData, IGraffitiStroke } from '../../../interface/Graffiti'
import { getPagePointer } from '../../event/pagePointer'
import type { IRenderContext } from '../../render/model/RenderContext'
import { Draw } from '../Draw'

export class Graffiti {
  private draw: Draw
  private options: DeepRequired<IEditorOption>
  private data: IGraffitiData[]
  private pageContainer: HTMLDivElement
  private isDrawing = false
  private startStroke: IGraffitiStroke | null = null

  constructor(draw: Draw, data?: IGraffitiData[]) {
    this.draw = draw
    this.options = draw.getOptions()
    this.data = data || []
    this.pageContainer = draw.getPageContainer()
    this.register()
  }

  private register() {
    this.pageContainer.addEventListener('mousedown', this.start.bind(this))
    this.pageContainer.addEventListener('mouseup', this.stop.bind(this))
    this.pageContainer.addEventListener('mouseleave', this.stop.bind(this))
    this.pageContainer.addEventListener('mousemove', this.drawing.bind(this))
  }

  private start(evt: MouseEvent) {
    if (!this.draw.isGraffitiMode()) return
    const pointer = getPagePointer(evt, this.pageContainer)
    if (!pointer) return
    this.isDrawing = true
    // 缓存起始数据
    const { scale } = this.options
    this.startStroke = {
      lineColor: this.options.graffiti.defaultLineColor,
      lineWidth: this.options.graffiti.defaultLineWidth,
      points: [pointer.x / scale, pointer.y / scale]
    }
  }

  private stop() {
    this.isDrawing = false
  }

  private drawing(evt: MouseEvent) {
    if (!this.isDrawing || !this.draw.isGraffitiMode()) return
    const pointer = getPagePointer(evt, this.pageContainer)
    if (!pointer) return
    // 移动超过至少2个像素后开始绘制
    const { x, y } = pointer
    const DISTANCE = 2
    if (
      this.startStroke &&
      Math.abs(this.startStroke.points[0] - x) < DISTANCE &&
      Math.abs(this.startStroke.points[1] - y) < DISTANCE
    ) {
      return
    }
    // 修改数据
    const pageNo = pointer.pageNo
    let currentValue = this.data.find(item => item.pageNo === pageNo)
    if (this.startStroke) {
      if (!currentValue) {
        currentValue = {
          pageNo,
          strokes: []
        }
        this.data.push(currentValue)
      }
      currentValue.strokes.push(this.startStroke)
      // 清空起始数据
      this.startStroke = null
    }
    if (!currentValue?.strokes?.length) return
    const { scale } = this.options
    const lastPoints =
      currentValue.strokes[currentValue.strokes.length - 1].points
    lastPoints.push(x / scale, y / scale)
    // 重新渲染
    this.draw.render({
      isCompute: false,
      isSetCursor: false,
      isSubmitHistory: false
    })
  }

  public getValue(): IGraffitiData[] {
    return this.data
  }

  public setValue(data: IGraffitiData[]) {
    this.stop()
    this.startStroke = null
    this.data = data
  }

  // 页面减少时清空对应页面涂鸦信息
  public compute() {
    const pageSize = this.draw.getPageRowList().length
    for (let d = this.data.length - 1; d >= 0; d--) {
      const pageNo = this.data[d].pageNo
      if (pageNo > pageSize - 1) {
        this.data.splice(d, 1)
      }
    }
  }

  public clear() {
    this.setValue([])
  }

  public render(ctx: IRenderContext, pageNo: number) {
    const strokes = this.data.find(item => item.pageNo === pageNo)?.strokes
    if (!strokes?.length) return
    const {
      graffiti: { defaultLineColor, defaultLineWidth },
      scale
    } = this.options
    ctx.save()
    for (let s = 0; s < strokes.length; s++) {
      const stroke = strokes[s]
      ctx.beginPath()
      ctx.strokeStyle = stroke.lineColor || defaultLineColor
      ctx.lineWidth = (stroke.lineWidth || defaultLineWidth) * scale
      ctx.moveTo(stroke.points[0] * scale, stroke.points[1] * scale)
      for (let p = 2; p < stroke.points.length; p += 2) {
        ctx.lineTo(stroke.points[p] * scale, stroke.points[p + 1] * scale)
      }
      ctx.stroke()
    }
    ctx.restore()
  }
}
