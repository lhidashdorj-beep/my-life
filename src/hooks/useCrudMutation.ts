import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/errors'

/**
 * Wraps a mutation with: success toast, Mongolian error toast, and invalidation
 * of every listed query root.
 */
export function useAppMutation<TVars, TResult = unknown>(
  fn: (vars: TVars) => Promise<TResult>,
  opts: { invalidate: readonly QueryKey[]; success?: string | ((r: TResult) => string); onSuccess?: (r: TResult, v: TVars) => void },
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result, vars) => {
      await Promise.all(opts.invalidate.map((key) => qc.invalidateQueries({ queryKey: key })))
      const msg = typeof opts.success === 'function' ? opts.success(result) : opts.success
      if (msg) toast.success(msg)
      opts.onSuccess?.(result, vars)
    },
    onError: (err) => {
      toast.error(errorMessage(err))
    },
  })
}
