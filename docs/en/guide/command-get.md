# Get Data Command

## How to Use

```javascript
import Editor from "@hufe921/canvas-editor"

const instance = new Editor(container, <IElement[]>data, options)
const value = instance.command.commandName()
```

## getValue

Feature: Get the current document value

Usage:

```javascript
const {
  version: string
  data: IEditorData
  options: IEditorOption
} = instance.command.getValue(options?: IGetValueOption)
```

## getValueAsync

Feature: Get the current document value (async)

Usage:

```javascript
const {
  version: string
  data: IEditorData
  options: IEditorOption
} = await instance.command.getValueAsync(options?: IGetValueOption)
```

## getImage

Feature: Gets the base64 string of the current page image. The Canvas backend returns `data:image/png;base64`, while the SVG backend returns `data:image/svg+xml;base64`. `pixelRatio` only applies to Canvas. Snapshots produced by `snapDomFunction` are embedded as `image` nodes in SVG output.

Usage:

```javascript
const base64StringList = await instance.command.getImage(option?: IGetImageOption)
```

## getOptions

Feature: Get editor options

Usage:

```javascript
const editorOption = await instance.command.getOptions()
```

## getWordCount

Feature: Get document word count

Usage:

```javascript
const wordCount = await instance.command.getWordCount()
```

## getCursorPosition

Feature: Get cursor position with coordinates

Usage:

```javascript
const range = instance.command.getCursorPosition()
```

## getDirection

Feature: Get the text direction of the current range anchor element. Returns `defaultDirection` when the cursor is inactive or the element has no explicit direction.

Usage:

```javascript
const direction: TextDirection = instance.command.getDirection()
```

## getRemainingContentHeight

Feature: Get remaining available content height on last page

Usage:

```javascript
const remainingHeight = instance.command.getRemainingContentHeight()
```

## computeElementListHeight

Feature: Compute element list height

Usage:

```javascript
const height = instance.command.computeElementListHeight(
  elementList: IElement[]
)
```

## getRange

Feature: Get range

Usage:

```javascript
const range = instance.command.getRange()
```

## getRangeText

Feature: Get range text

Usage:

```javascript
const rangeText = instance.command.getRangeText()
```

## getRangeRects

Feature: Get rendered rectangles for a specific range.

Usage:

```javascript
const rangeRects = instance.command.getRangeRects(range: IRange)
```

## getRangeContext

Feature: Get range context

Usage:

```javascript
const rangeContext = instance.command.getRangeContext()
```

## getRangeRow

Feature: Get range row element list

Usage:

```javascript
const rowElementList = instance.command.getRangeRow()
```

## getKeywordRangeList

Feature: Get range list by keyword

Usage:

```javascript
const rangeList = instance.command.getKeywordRangeList()
```

## getKeywordContext

Feature: Get context list by keyword

Usage:

```javascript
const keywordContextList = instance.command.getKeywordContext(payload: string)
```

## getSpellcheckWordList

Feature: Get words and element indexes from the main document and table
cells for external spellcheck plugins such as Typo.js or nspell. The editor
only provides tokenization and index mapping; it does not bundle a dictionary.

Usage:

```javascript
const wordList = instance.command.getSpellcheckWordList()
```

## getRangeParagraph

Feature: Get range paragraph element list

Usage:

```javascript
const paragraphElementList = instance.command.getRangeParagraph()
```

## getSurroundElementList

Feature: Get a specified number of elements before or after the cursor (returned in document order, useful for text input prediction). `direction` is `SurroundPosition.BEFORE` (default) or `SurroundPosition.AFTER`, and `length` is the number of elements (default `1`). `null` is returned when the cursor is inactive.

Usage:

```javascript
const beforeElementList = instance.command.getSurroundElementList(option: IGetSurroundElementListOption)
```

## getPaperMargin

Feature: Gets the margins

Usage:

```javascript
const [top: number, right: number, bottom: number, left: number] =
  instance.command.getPaperMargin()
```

## getColumns

Feature: Get the current column configuration. Returns `null` when columns are disabled.

Usage:

```javascript
const columns: IColumnOption | null = instance.command.getColumns()
```

## getSearchNavigateInfo

Feature: Get search navigation information

Usage:

```javascript
const {
  index: number;
  count: number;
} = instance.command.getSearchNavigateInfo()
```

## getCatalog

Feature: Get directory

Usage:

```javascript
const catalog = await instance.command.getCatalog()
```

## getHTML

Feature: Get HTML

Usage:

```javascript
const {
  header: string
  main: string
  footer: string
} = await instance.command.getHTML()
```

## getText

Feature: Get text

Usage:

```javascript
const {
  header: string
  main: string
  footer: string
} = await instance.command.getText()
```

## getLocale

Feature: Get current locale

Usage:

```javascript
const locale = await instance.command.getLocale()
```

## getGroupIds

Feature: Get all group ids

Usage:

```javascript
const groupIds = await instance.command.getGroupIds()
```

## getGroupRectList

Feature: Get the rect list of grouped elements (split into multiple rects across rows or pages), which can be used to draw annotation connection lines, etc.

Usage:

```javascript
const rectList = instance.command.getGroupRectList(groupId)
```

Control-related commands have moved to [Control-Commands](./control/command.md).

## getContainer

Feature: Get editor container

Usage:

```javascript
const container = await instance.command.getContainer()
```

## getTitleValue

Feature: Get title value

Usage:

```javascript
const {
  value: string | null
  elementList: IElement[]
  zone: EditorZone
}[] = await instance.command.getTitleValue(payload: IGetTitleValueOption)
```

## getPositionContextByEvent

Feature: Get position context by mouse event

Usage:

```javascript
const {
  pageNo: number
  element: IElement | null
  rangeRect: RangeRect | null
  tableInfo: ITableInfoByEvent | null
}[] = await instance.command.getPositionContextByEvent(evt: MouseEvent, options?: IPositionContextByEventOption)
```

demo:

```javascript
instance.eventBus.on(
  'mousemove',
  debounce(evt => {
    const positionContext = instance.command.getPositionContextByEvent(evt)
    console.log(positionContext)
  }, 200)
)``
```

## getElementById

Feature: Get element list by id

Usage:

```javascript
const elementList = await instance.command.getElementById(payload: IGetElementByIdOption)
```

## getAreaValue

Feature: Get area value

Usage:

```javascript
const {
  id?: string
  area: IArea
  value: IElement[]
  startPageNo: number
  endPageNo: number
} = instance.command.getAreaValue(options: IGetAreaValueOption)
```

## getFootnoteValue

Feature: Get footnote content by footnote ID.

Usage:

```javascript
const {
  id: string
  value: IElement[]
} | null = instance.command.getFootnoteValue(options: IGetFootnoteValueOption)
```

## getTextBoxValue

Feature: Get the content of a text box by its ID.

Usage:

```javascript
const {
  id: string
  value: IElement[]
} | null = instance.command.getTextBoxValue(options: IGetTextBoxValueOption)
```
