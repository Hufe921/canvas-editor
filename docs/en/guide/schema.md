# Data Structure

```typescript
interface IElement {
  // basic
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
  valueList?: IElement[]; // Use of composite elements (hyperlinks, titles, lists, and so on).
  extension?: unknown;
  externalId?: string;
  hide?: boolean;
  hint?: string; // Hover hint text (requires the hint option to be enabled)
  // style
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
  // Text direction: left-to-right, right-to-left, or auto (first strong character)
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
  // left indent
  indentLeft?: number;
  // right indent
  indentRight?: number;
  // first-line indent (negative for hanging indent)
  indentFirstLine?: number;
  // paragraph tab stops (relative to the left margin)
  tabStops?: {
    position: number;
    type: TabStopType;
    // leader: none | dot | hyphen | underline
    leader?: TabStopLeader;
  }[];
  letterSpacing?: number;
  textDecoration?: {
    style?: TextDecorationStyle;
  };
  // groupIds
  groupIds?: string[];
  // table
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
      hint?: string; // Cell hover hint text: shown when the cursor enters any element in the cell
    }[];
  }[];
  borderType?: TableBorder;
  borderColor?: string;
  borderWidth?: number;
  borderExternalWidth?: number;
  tableToolDisabled?: boolean;
  tableDisplay?: {
    INLINE = 'inline', // Exclusive row (default): forced line breaks before and after the table
    BLOCK = 'block' // Non-exclusive row: laid out as an inline box, can share a line with text
  };
  // When non-exclusive: vertical alignment of the line content relative to the table, top by default
  verticalAlign?: VerticalAlign;
  // Hyperlinks
  url?: string;
  // Superscript and subscript
  actualSize?: number;
  // Dividing line
  dashArray?: number[]; // Array for dashed line style
  lineWidth?: number; // Line width of the separator
  paperDirection?: PaperDirection; // Orientation after a page break
  // control
  control?: IControl; // Control data structure, see: Control-Options
  controlComponent?: {
    PREFIX = 'prefix',
    POSTFIX = 'postfix',
    PLACEHOLDER = 'placeholder',
    VALUE = 'value',
    CHECKBOX = 'checkbox',
    RADIO = 'radio'
  };
  // checkbox
  checkbox?: {
    value: boolean | null;
    markType?: CheckboxMarkType;
  };
  // radio
  radio?: {
    value: boolean | null;
  };
  // LaTeX
  laTexSVG?: string;
  // date
  dateFormat?: string;
  // picture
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
    x: number;      // Crop start X coordinate (relative to original image)
    y: number;      // Crop start Y coordinate (relative to original image)
    width: number;  // Crop width
    height: number; // Crop height
  }
  imgRotation?: number; // Clockwise rotation in degrees; inline images occupy their rotated bounding box
  imgCaption?: {
    value: string;  // Caption content, supports {imageNo} placeholder
    color?: string; // Caption font color
    font?: string;  // Caption font family
    size?: number;  // Caption font size
    top?: number;   // Spacing between caption and image
  }
  imgToolDisabled?: boolean;
  imgPreviewDisabled?: boolean;
  // block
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
  // title
  level?: TitleLevel;
  title?: {
    conceptId?: string;
    deletable?: boolean;
    disabled?: boolean;
  };
  // list
  listType?: ListType;
  listStyle?: ListStyle;
  listWrap?: boolean;
  listLevel?: number;
  // area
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
  // label
  labelId?: string;
  label?: {
    color?: string;
    backgroundColor?: string;
    borderRadius?: number;
    padding?: IPadding;
  };
  // text box: the anchor takes no layout space, content is stored in valueList, width/height are the box size
  textBox?: {
    x?: number; // Relative to the top-left of its page, defaults to the anchor position
    y?: number;
    padding?: IPadding;
    borderColor?: string;
    borderWidth?: number;
    backgroundColor?: string; // Defaults to #F5F8FF, set to transparent to show the body text behind
  };
  // shape: text is stored in valueList, width/height are the shape size; by default it floats above text and the anchor takes no layout space, inline modes flow with text
  shape?: {
    type: ShapeType | string; // Built-in shape type or a registered custom shape type
    x?: number; // Relative to the top-left of its page, defaults to the anchor position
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
    properties?: Record<string, unknown>; // Custom shape drawing parameters; do not store functions
    text?: string;
    textColor?: string;
    fontSize?: number;
  };
  // Shape display mode, defaults to floating above text
  shapeDisplay?: {
    BLOCK = 'block', // Embed: flows with text
    INLINE = 'inline', // Up down: occupies its own line
    FLOAT_TOP = 'float-top', // Float above text
    FLOAT_BOTTOM = 'float-bottom' // Float below text
  };
}
```
