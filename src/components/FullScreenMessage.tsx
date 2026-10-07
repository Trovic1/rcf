import type { ReactNode } from 'react'
import Wordmark from '../ui/Wordmark'

export default function FullScreenMessage({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-navy p-8 text-center text-on-navy">
      <Wordmark className="h-10 w-auto" />
      <h1 className="caps text-sm text-on-navy-2">{title}</h1>
      {body && <p className="max-w-sm text-on-navy-2">{body}</p>}
      {children}
    </main>
  )
}
