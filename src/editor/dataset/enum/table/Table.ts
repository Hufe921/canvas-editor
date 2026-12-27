export enum TableBorder {
  ALL = 'all',
  EMPTY = 'empty',
  EXTERNAL = 'external',
  INTERNAL = 'internal',
  DASH = 'dash'
}

export enum TdBorder {
  TOP = 'top',
  RIGHT = 'right',
  BOTTOM = 'bottom',
  LEFT = 'left'
}

export enum TdSlash {
  FORWARD = 'forward', // 正斜线 /
  BACK = 'back' // 反斜线 \
}

// 表格排版方式（语义与 ImageDisplay 一致）
export enum TableDisplay {
  INLINE = 'inline', // 独占行：表格前后强制换行（默认）
  BLOCK = 'block' // 非独占行：作为行内盒子参与排版，可与文字同行
}
