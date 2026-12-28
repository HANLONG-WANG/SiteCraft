import type { Exchange } from '../../../../core/messages'

export interface DetailRequest {
  work: string
  duration: number
}

type LookupRequest =
  | ({ kind: 'lookup', manual: boolean } & DetailRequest)
  | { kind: 'cancel', work: string }

export interface RelayMessages {
  action: 'manual'
  worker: Exchange<LookupRequest, string[]>
  page: Exchange<DetailRequest, string[]>
}
