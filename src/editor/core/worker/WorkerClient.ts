interface IWorkerMessage<T> {
  requestId: number
  data: T
}

export class WorkerClient<TInput, TResult> {
  private requestId = 0
  private pending = new Map<
    number,
    {
      resolve: (data: TResult) => void
      reject: (reason: unknown) => void
    }
  >()

  constructor(private worker: Worker) {
    worker.onmessage = (evt: MessageEvent<IWorkerMessage<TResult>>) => {
      const { requestId, data } = evt.data
      this.pending.get(requestId)?.resolve(data)
      this.pending.delete(requestId)
    }
    worker.onerror = evt => this.rejectPending(evt)
  }

  public request(data: TInput): Promise<TResult> {
    return new Promise((resolve, reject) => {
      const requestId = ++this.requestId
      this.worker.postMessage({ requestId, data })
      this.pending.set(requestId, { resolve, reject })
    })
  }

  private rejectPending(reason: unknown) {
    this.pending.forEach(pending => pending.reject(reason))
    this.pending.clear()
  }

  public destroy() {
    this.worker.terminate()
    this.rejectPending(new Error('Worker terminated'))
  }
}

export function createWorkerHandler<TInput, TResult>(
  handle: (data: TInput) => TResult
) {
  return (evt: MessageEvent<IWorkerMessage<TInput>>) => {
    const { requestId, data } = evt.data
    postMessage({ requestId, data: handle(data) })
  }
}
