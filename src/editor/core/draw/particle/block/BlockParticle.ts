import { EDITOR_PREFIX } from '../../../../dataset/constant/Editor'
import { BlockType } from '../../../../dataset/enum/Block'
import { ElementType } from '../../../../dataset/enum/Element'
import { IIframeInfo } from '../../../../interface/Block'
import { DeepRequired } from '../../../../interface/Common'
import { IEditorOption } from '../../../../interface/Editor'
import { IRowElement } from '../../../../interface/Row'
import { loadImage, supportsHtmlInCanvas } from '../../../../utils'
import type { IRenderContext } from '../../../render/model/RenderContext'
import { SVG_NAMESPACE } from '../../../render/svg/scene/SvgNodeFactory'
import { Draw } from '../../Draw'
import { BaseBlock } from './modules/BaseBlock'

type HtmlInCanvasRenderingContext2D = CanvasRenderingContext2D & {
  drawElementImage?: (
    element: HTMLElement,
    dx: number,
    dy: number,
    dwidth?: number,
    dheight?: number
  ) => void
}

// iframe 加载超时时间,超时的块跳过绘制
const IFRAME_LOAD_TIMEOUT = 5000
// iframe 加载完成后等待首帧渲染的时间
const NATIVE_DRAW_DELAY = 500

// 等待 iframe 加载完成并留出首帧渲染时间,超时返回 false。
// 不等待加载就绘制曾导致渲染进程挂起(Chrome 159)
function waitForIframeReady(iframe: HTMLIFrameElement): Promise<boolean> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), IFRAME_LOAD_TIMEOUT)
    iframe.addEventListener(
      'load',
      () => {
        clearTimeout(timer)
        setTimeout(() => resolve(true), NATIVE_DRAW_DELAY)
      },
      { once: true }
    )
  })
}

// 记录各级滚动容器的滚动位置,返回恢复函数
function createScrollRestorer(element: HTMLElement): () => void {
  const scrollers: HTMLElement[] = []
  for (let el: HTMLElement | null = element; el; el = el.parentElement) {
    scrollers.push(el)
  }
  const positions = scrollers.map(el => [el.scrollTop, el.scrollLeft])
  return () =>
    scrollers.forEach((el, i) => {
      el.scrollTop = positions[i][0]
      el.scrollLeft = positions[i][1]
    })
}

export class BlockParticle {
  private draw: Draw
  private options: DeepRequired<IEditorOption>
  private container: HTMLDivElement
  private blockContainer: HTMLDivElement
  private blockMap: Map<string, BaseBlock>

  constructor(draw: Draw) {
    this.draw = draw
    this.options = draw.getOptions()
    this.container = draw.getContainer()
    this.blockMap = new Map()
    this.blockContainer = this._createBlockContainer()
    this.container.append(this.blockContainer)
  }

  private _createBlockContainer(): HTMLDivElement {
    const blockContainer = document.createElement('div')
    blockContainer.classList.add(`${EDITOR_PREFIX}-block-container`)
    return blockContainer
  }

  public getDraw(): Draw {
    return this.draw
  }

  public getBlockContainer(): HTMLDivElement {
    return this.blockContainer
  }

  public render(
    ctx: IRenderContext,
    pageNo: number,
    element: IRowElement,
    x: number,
    y: number
  ) {
    // 优先使用缓存block
    const id = element.id!
    let cacheBlock = this.blockMap.get(id)
    if (!cacheBlock) {
      cacheBlock = new BaseBlock(this, element)
      cacheBlock.render()
      this.blockMap.set(id, cacheBlock)
    }
    // 打印模式截图，其他模式更新位置
    if (this.draw.isPrintMode()) {
      cacheBlock.snapshot(ctx, pageNo, x, y)
    } else {
      cacheBlock.setClientRects(pageNo, x, y)
    }
    // 更新block状态
    cacheBlock.setStatus()
  }

  public clear() {
    if (!this.blockMap.size) return
    const elementList = this.draw.getOriginalMainElementList()
    const blockElementIds: string[] = []
    for (let e = 0; e < elementList.length; e++) {
      const element = elementList[e]
      if (element.type === ElementType.BLOCK) {
        blockElementIds.push(element.id!)
      }
    }
    this.blockMap.forEach(block => {
      const id = block.getBlockElement().id!
      if (!blockElementIds.includes(id)) {
        block.remove()
        this.blockMap.delete(id)
      }
    })
  }

  public update() {
    this.blockMap.forEach(baseBlock => {
      const element = baseBlock.getBlockElement()
      // 更新iframe srcdoc
      if (
        element.block?.type === BlockType.IFRAME &&
        element.block.iframeBlock?.srcdoc
      ) {
        const iframe = baseBlock.getIFrameBlock?.()?.getIframe?.()
        if (iframe?.contentDocument) {
          element.block.iframeBlock.srcdoc =
            iframe.contentDocument.documentElement.outerHTML
        }
      }
    })
  }

  public async drawIframeToPage(
    pageList: HTMLCanvasElement[],
    snapDomFunction: (iframe: HTMLIFrameElement) => Promise<string>
  ) {
    const tasks: Promise<void>[] = []
    this.blockMap.forEach(cacheBlock => {
      if (cacheBlock.getBlockElement().block?.type !== BlockType.IFRAME) return
      const positionInfo = cacheBlock.getPositionInfo()
      if (!positionInfo) return
      const iframe = cacheBlock.getIFrameBlock()?.getIframe()
      if (!iframe) return
      const { pageNo, x, y } = positionInfo
      const ctx = pageList[pageNo]?.getContext('2d')
      if (!ctx) return
      const { width, height } = cacheBlock.getBlockElement().metrics
      tasks.push(
        snapDomFunction(iframe)
          .then(base64 => loadImage(base64))
          .then(img => ctx.drawImage(img, x, y, width, height))
      )
    })
    await Promise.allSettled(tasks)
  }

  public async drawIframeToSvgPage(
    pageList: SVGSVGElement[],
    snapDomFunction: (iframe: HTMLIFrameElement) => Promise<string>
  ): Promise<void> {
    const tasks: Promise<void>[] = []
    this.blockMap.forEach(cacheBlock => {
      if (cacheBlock.getBlockElement().block?.type !== BlockType.IFRAME) return
      const positionInfo = cacheBlock.getPositionInfo()
      if (!positionInfo) return
      const iframe = cacheBlock.getIFrameBlock()?.getIframe()
      if (!iframe) return
      const { pageNo, x, y } = positionInfo
      const page = pageList[pageNo]
      if (!page) return
      const { width, height } = cacheBlock.getBlockElement().metrics
      tasks.push(
        snapDomFunction(iframe).then(base64 => {
          const image = document.createElementNS(SVG_NAMESPACE, 'image')
          image.setAttribute('x', String(x))
          image.setAttribute('y', String(y))
          image.setAttribute('width', String(width))
          image.setAttribute('height', String(height))
          image.setAttribute('preserveAspectRatio', 'none')
          image.setAttribute('href', base64)
          page.append(image)
        })
      )
    })
    await Promise.allSettled(tasks)
  }

  // HTML-in-Canvas(Chrome 157+)原生导出:在页 canvas 内为 iframe 块创建副本,
  // 经 drawElementImage 光栅化进页面位图,结束后移除副本并恢复滚动位置
  public async drawIframeToPageNative(pageList: HTMLCanvasElement[]) {
    if (!supportsHtmlInCanvas()) return
    const cloneItems: HTMLElement[] = []
    const pages = new Set<HTMLCanvasElement>()
    const tasks: Promise<void>[] = []
    let restoreScroll = () => {}
    try {
      this.blockMap.forEach(cacheBlock => {
        const element = cacheBlock.getBlockElement()
        if (element.block?.type !== BlockType.IFRAME) return
        const positionInfo = cacheBlock.getPositionInfo()
        const iframeBlock = cacheBlock.getIFrameBlock()
        const iframe = iframeBlock?.getIframe()
        if (!positionInfo || !iframeBlock || !iframe) return
        const { pageNo, x, y } = positionInfo
        const page = pageList[pageNo]
        const blockItem = iframe.closest<HTMLElement>(
          `.${EDITOR_PREFIX}-block-item`
        )
        if (!page || !blockItem) return
        // 用副本参与光栅化:移动原节点会导致编辑中的 iframe 重载
        const cloneItem = blockItem.cloneNode(false) as HTMLElement
        cloneItem.style.left = '0px'
        cloneItem.style.top = '0px'
        cloneItem.setAttribute('drawable', '')
        const cloneIframe = iframe.cloneNode(false) as HTMLIFrameElement
        cloneItem.append(cloneIframe)
        page.setAttribute('content', 'drawable')
        page.append(cloneItem)
        iframeBlock.defineIframeProperties(cloneIframe.contentWindow!)
        cloneItems.push(cloneItem)
        pages.add(page)
        const { width, height } = element.metrics
        tasks.push(
          waitForIframeReady(cloneIframe).then(ready => {
            if (!ready) {
              console.warn(
                `[canvas-editor] block ${element.id} iframe load timeout`
              )
              return
            }
            const ctx = page.getContext('2d') as HtmlInCanvasRenderingContext2D
            try {
              ctx.drawElementImage?.(cloneItem, x, y, width, height)
            } catch (error) {
              // 页面未被渲染时没有可用的快照:跳过该块,不中断导出
              console.warn(
                `[canvas-editor] block ${element.id} native draw skipped:`,
                error
              )
            }
          })
        )
      })
      if (!cloneItems.length) return
      // 视口外的页不会被浏览器绘制,需先滚入视口
      restoreScroll = createScrollRestorer(cloneItems[0])
      pages.forEach(page =>
        page.scrollIntoView({ block: 'start', behavior: 'instant' })
      )
      await Promise.allSettled(tasks)
    } finally {
      cloneItems.forEach(cloneItem => cloneItem.remove())
      pages.forEach(page => page.removeAttribute('content'))
      restoreScroll()
    }
  }

  public pickIframeInfo(): IIframeInfo[][] {
    const result: IIframeInfo[][] = []
    const { scale } = this.options
    this.blockMap.forEach(cacheBlock => {
      const element = cacheBlock.getBlockElement()

      if (
        !element.block?.iframeBlock ||
        element.block.type !== BlockType.IFRAME
      ) {
        return
      }

      // 获取位置信息
      const positionInfo = cacheBlock.getPositionInfo()
      if (!positionInfo) return

      const { pageNo, x, y } = positionInfo
      if (!result[pageNo]) {
        result[pageNo] = []
      }

      result[pageNo].push({
        x,
        y,
        width: element.metrics.width / scale,
        height: element.metrics.height / scale,
        src: element.block.iframeBlock.src,
        srcdoc: element.block.iframeBlock.srcdoc
      })
    })

    return result
  }
}
