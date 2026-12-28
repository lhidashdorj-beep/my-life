/** Password policy for the owner account. Returns a Mongolian error message, or null if acceptable. */
export function passwordProblem(pw: string, confirm: string): string | null {
  if (pw.length < 10) return 'Нууц үг дор хаяж 10 тэмдэгт байна.'
  if (!/[a-zA-Zа-яА-ЯөүёӨҮЁ]/.test(pw) || !/\d/.test(pw)) return 'Нууц үгэнд үсэг болон тоо хоёулаа орно.'
  if (pw !== confirm) return 'Нууц үг таарахгүй байна.'
  return null
}
