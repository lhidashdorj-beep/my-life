interface PgLikeError {
  code?: string
  message?: string
  details?: string | null
  hint?: string | null
  status?: number
  name?: string
}

const CYRILLIC = /[Ѐ-ӿ]/

/** Turn Supabase / Postgres / network errors into a Mongolian message for the user. */
export function errorMessage(err: unknown): string {
  if (!err) return 'Тодорхойгүй алдаа гарлаа.'
  if (typeof err === 'string') return err
  const e = err as PgLikeError

  // Messages raised by our own database functions are already in Mongolian.
  if (e.message && CYRILLIC.test(e.message)) return e.message

  const msg = (e.message ?? '').toLowerCase()
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('load failed'))
    return 'Сервертэй холбогдож чадсангүй. Интернэт холболтоо шалгана уу.'
  if (msg.includes('invalid login credentials')) return 'Имэйл эсвэл нууц үг буруу байна.'
  if (msg.includes('email not confirmed')) return 'Имэйл хаяг баталгаажаагүй байна.'
  if (msg.includes('jwt expired') || msg.includes('invalid jwt') || e.status === 401)
    return 'Нэвтрэх хугацаа дууссан. Дахин нэвтэрнэ үү.'
  if (msg.includes('rate limit') || e.status === 429) return 'Хэт олон оролдлого хийлээ. Түр хүлээгээд дахин оролдоно уу.'
  if (msg.includes('payload too large') || msg.includes('maximum allowed size') || e.status === 413)
    return 'Файлын хэмжээ хэт том байна.'
  if (msg.includes('mime type') || msg.includes('invalid_mime_type')) return 'Энэ төрлийн файл зөвшөөрөгдөөгүй.'
  if (msg.includes('password should be')) return 'Нууц үг хэт богино эсвэл сул байна.'

  switch (e.code) {
    case '23505':
      return 'Ийм бичлэг аль хэдийн байна (давхардсан нэр эсвэл утга).'
    case '23503':
      return 'Энэ бичлэгтэй холбоотой өөр мэдээлэл байгаа тул үйлдлийг гүйцэтгэх боломжгүй. (Жишээ нь: гүйлгээтэй дансыг устгахын оронд архивлана уу.)'
    case '23514':
    case '23502':
    case '22P02':
    case '22003':
    case '22023':
      return 'Оруулсан өгөгдөл буруу байна. Талбаруудаа шалгана уу.'
    case '42501':
      return 'Энэ үйлдлийг хийх эрхгүй байна.'
    case 'PGRST116':
      return 'Бичлэг олдсонгүй.'
    case 'PGRST301':
      return 'Нэвтрэх хугацаа дууссан. Дахин нэвтэрнэ үү.'
  }
  return 'Алдаа гарлаа. Дахин оролдоно уу.'
}
