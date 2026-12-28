import { Info } from 'lucide-react'

export function Hint({ text }: { text: string }) {
  return <span className="hint" tabIndex={0} role="img" aria-label={text}>
    <Info size={14} /><span role="tooltip">{text}</span>
  </span>
}
