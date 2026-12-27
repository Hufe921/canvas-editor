import { IPadding } from '../../interface/Common'

// 边框命中与拖拽判定宽度（未缩放单位）
export const TEXT_BOX_BORDER_SIZE = 4
// 文本框最小尺寸（未缩放单位）
export const TEXT_BOX_MIN_SIZE = 20

export const defaultTextBoxAttr = {
  width: 200,
  height: 100,
  padding: [5, 5, 5, 5] as IPadding,
  borderColor: '#4182D9',
  borderWidth: 1,
  backgroundColor: '#F5F8FF'
}
