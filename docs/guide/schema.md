# 数据结构

```typescript
interface IElement {
  // 基础
  id?: string;
  type?: {
    TEXT = 'text',
    IMAGE = 'image',
    TABLE = 'table',
    HYPERLINK = 'hyperlink',
    SUPERSCRIPT = 'superscript',
    SUBSCRIPT = 'subscript',
    SEPARATOR = 'separator',
    PAGE_BREAK = 'pageBreak',
    CONTROL = 'control',
    CHECKBOX = 'checkbox',
    RADIO = 'radio',
    LATEX = 'latex',
    TAB = 'tab',
    DATE = 'date',
    BLOCK = 'block',
    TEXT_BOX = 'textBox',
    SHAPE = 'shape'
  };
  value: string;
  valueList?: IElement[]; // 复合元素（超链接、标题、列表等）使用
  extension?: unknown;
  externalId?: string;
  hide?: boolean;
  hint?: string; // 悬浮提示文案：（需在配置中开启 hint 总开关）
  // 样式
  font?: string;
  size?: number;
  width?: number;
  height?: number;
  bold?: boolean;
  color?: string;
  highlight?: string;
  italic?: boolean;
  underline?: boolean;
  strikeout?: boolean;
  // 文字方向：从左到右、从右到左、自动（按首个强方向字符）
  direction?: {
    LTR = 'ltr',
    RTL = 'rtl',
    AUTO = 'auto'
  };
  rowFlex?: {
    LEFT = 'left',
    CENTER = 'center',
    RIGHT = 'right',
    START = 'start',
    END = 'end',
    ALIGNMENT = 'alignment',
    JUSTIFY = 'justify'
  };
  rowMargin?: number;
  spacingBefore?: number;
  spacingAfter?: number;
  // 左缩进
  indentLeft?: number;
  // 右缩进
  indentRight?: number;
  // 首行缩进（负数为悬挂缩进）
  indentFirstLine?: number;
  // 段落制表位（距版心左缘）
  tabStops?: {
    position: number;
    type: TabStopType;
    // 前导符：none | dot | hyphen | underline
    leader?: TabStopLeader;
  }[];
  letterSpacing?: number;
  textDecoration?: {
    style?: TextDecorationStyle;
  };
  // 组信息-可用于批注等其他成组使用场景
  groupIds?: string[];
  // 表格
  conceptId?: string;
  colgroup?: {
    width: number;
  }[];
  trList?: {
    height: number;
    pagingRepeat?: boolean;
    extension?: unknown;
    externalId?: string;
    tdList: {
      colspan: number;
      rowspan: number;
      conceptId?: string;
      verticalAlign?: VerticalAlign;
      backgroundColor?: string;
      borderColor?: string;
      borderWidth?: number;
      borderTypes?: TdBorder[];
      slashTypes?: TdSlash[];
      value: IElement[];
      extension?: unknown;
      externalId?: string;
      disabled?: boolean;
      deletable?: boolean;
      hint?: string; // 单元格悬浮提示文案：鼠标移入单元格内任意元素时展示
    }[];
  }[];
  borderType?: TableBorder;
  borderColor?: string;
  borderWidth?: number;
  borderExternalWidth?: number;
  tableToolDisabled?: boolean;
  tableDisplay?: {
    INLINE = 'inline', // 独占行（默认）：表格前后强制换行
    BLOCK = 'block' // 非独占行：作为行内盒子参与排版，可与文字同行
  };
  // 非独占行时同行内容相对表格的垂直对齐，默认顶端对齐
  verticalAlign?: VerticalAlign;
  // 超链接
  url?: string;
  // 上下标
  actualSize?: number;
  // 分割线
  dashArray?: number[]; // 分割线的虚线样式数组
  lineWidth?: number; // 分割线的线宽
  paperDirection?: PaperDirection; // 分页符之后页面的纸张方向
  // 控件
  control?: IControl; // 控件数据结构详见：控件-配置
  controlComponent?: {
    PREFIX = 'prefix',
    POSTFIX = 'postfix',
    PLACEHOLDER = 'placeholder',
    VALUE = 'value',
    CHECKBOX = 'checkbox',
    RADIO = 'radio'
  };
  // 复选框
  checkbox?: {
    value: boolean | null;
    markType?: CheckboxMarkType;
  };
  // 单选框
  radio?: {
    value: boolean | null;
  };
  // LaTeX
  laTexSVG?: string;
  // 日期
  dateFormat?: string;
  // 图片
  imgDisplay?: {
    INLINE = 'inline',
    BLOCK = 'block',
    SURROUND = 'surround',
    FLOAT_TOP = 'float-top',
    FLOAT_BOTTOM = 'float-bottom'
  }
  imgFloatPosition?: {
    x: number;
    y: number;
    pageNo?: number;
  }
  imgCrop?: {
    x: number;      // 裁剪起始X坐标（相对于原图）
    y: number;      // 裁剪起始Y坐标（相对于原图）
    width: number;  // 裁剪宽度
    height: number; // 裁剪高度
  }
  imgRotation?: number; // 顺时针旋转角度（度），行内图片按旋转外接框占位
  imgCaption?: {
    value: string;  // 题注内容，支持{imageNo}占位符
    color?: string; // 题注字体颜色
    font?: string;  // 题注字体
    size?: number;  // 题注字号
    top?: number;   // 题注与图片的间距
  }
  imgToolDisabled?: boolean;
  imgPreviewDisabled?: boolean;
  // 内容块
  block?: {
    type: {
      IFRAME = 'iframe',
      VIDEO = 'video'
    };
    iframeBlock?: {
      src?: string;
      srcdoc?: string;
      sandbox?: string[];
      allow?: string[];
    };
    videoBlock?: {
      src: string;
    };
  };
  // 标题
  level?: TitleLevel;
  title?: {
    conceptId?: string;
    deletable?: boolean;
    disabled?: boolean;
  };
  // 列表
  listType?: ListType;
  listStyle?: ListStyle;
  listWrap?: boolean;
  listLevel?: number;
  // 区域
  areaId?: string;
  area?: {
    extension?: unknown;
    top?: number;
    minHeight?: number;
    hide?: boolean;
    borderColor?: string;
    backgroundColor?: string;
    mode?: AreaMode;
    deletable?: boolean;
    resizable?: boolean;
    placeholder?: IPlaceholder;
  };
  // 标签
  labelId?: string;
  label?: {
    color?: string;
    backgroundColor?: string;
    borderRadius?: number;
    padding?: IPadding;
  };
  // 文本框：锚点不占版面，内容存放在 valueList，width/height 为文本框尺寸
  textBox?: {
    x?: number; // 相对所在页左上角，缺省取锚点位置
    y?: number;
    padding?: IPadding;
    borderColor?: string;
    borderWidth?: number;
    backgroundColor?: string; // 默认 #F5F8FF，设为 transparent 透出正文
  };
  // 形状：文字存放在 valueList，width/height 为形状尺寸；缺省浮于文字上方锚点不占版面，行内模式随文字排版
  shape?: {
    type: ShapeType | string; // 内置形状类型或已注册的自定义形状类型
    x?: number; // 相对所在页左上角，缺省取锚点位置
    y?: number;
    rotation?: number;
    fillColor?: string;
    strokeColor?: string;
    strokeWidth?: number;
    dashArray?: number[];
    opacity?: number;
    fillOpacity?: number;
    strokeOpacity?: number;
    flipHorizontal?: boolean;
    flipVertical?: boolean;
    properties?: Record<string, unknown>; // 自定义形状绘制参数，不存放函数
    text?: string;
    textColor?: string;
    fontSize?: number;
  };
  // 形状显示模式，缺省浮于文字上方
  shapeDisplay?: {
    BLOCK = 'block', // 嵌入型：随文字排版
    INLINE = 'inline', // 上下型：独占一行
    FLOAT_TOP = 'float-top', // 浮于文字上方
    FLOAT_BOTTOM = 'float-bottom' // 衬于文字下方
  };
}
```
