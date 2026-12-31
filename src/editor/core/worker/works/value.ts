import { IGetValueOption } from '../../../interface/Draw'
import { IEditorData } from '../../../interface/Editor'
import { zipElementList } from '../../../utils/element'
import { createWorkerHandler } from '../WorkerClient'

export interface IGetValueWorkerOption {
  data: Required<IEditorData>
  options?: IGetValueOption
}

onmessage = createWorkerHandler((payload: IGetValueWorkerOption) => {
  const { options, data } = payload
  const { extraPickAttrs = [] } = options || {}

  return {
    header: zipElementList(data.header, {
      extraPickAttrs,
      isClone: false
    }),
    main: zipElementList(data.main, {
      extraPickAttrs,
      isClassifyArea: true,
      isClone: false
    }),
    footer: zipElementList(data.footer, {
      extraPickAttrs,
      isClone: false
    }),
    graffiti: data.graffiti
  }
})
