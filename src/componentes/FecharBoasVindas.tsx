'use client'

import { useRouter } from 'next/navigation'

export function FecharBoasVindas({ cookie }: { cookie: string }) {
  const router = useRouter()
  return (
    <button className="botao" onClick={() => {
      document.cookie = `${cookie}=fechada; path=/; max-age=31536000; samesite=lax`
      router.refresh()
    }}>Fechar</button>
  )
}
