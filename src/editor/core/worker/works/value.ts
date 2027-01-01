import { IGetValueOption } from '../../../interface/Draw'
import { IEditorData } from '../../../interface/Editor'
import { zipEditorData } from '../../../utils/element'
import { createWorkerHandler } from '../WorkerClient'

export interface IGetValueWorkerOption {
  data: Required<IEditorData>
  options?: IGetValueOption
}

onmessage = createWorkerHandler((payload: IGetValueWorkerOption) => {
  const { options, data } = payload
  return zipEditorData(data, options?.extraPickAttrs, false)
})
