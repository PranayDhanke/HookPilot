import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export type Environment = { id: string; name: string }
export type WorkspaceMembership = {
  workspace: { id: string; name: string; slug: string }
  role?: string
}
export type DashboardContext = {
  user: { id: string; email: string; displayName: string | null }
  workspace: { id: string; name: string; slug: string } | null
  role?: string
  environments: Environment[]
  activeEnvironment?: Environment | null
  memberships?: WorkspaceMembership[]
}

const tokenCookie = 'hp_session'
const contextCookie = 'hp_context'

function signContext(token: string, encodedContext: string) {
  return createHmac('sha256', token).update(encodedContext).digest()
}

export async function getDashboardSession(): Promise<DashboardContext | null> {
  const jar = await cookies()
  const token = jar.get(tokenCookie)?.value
  const signedContext = jar.get(contextCookie)?.value
  if (!token || !signedContext) return null

  const separator = signedContext.lastIndexOf('.')
  if (separator < 1) return null
  const encodedContext = signedContext.slice(0, separator)
  const suppliedSignature = Buffer.from(signedContext.slice(separator + 1), 'base64url')
  const expectedSignature = signContext(token, encodedContext)
  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) return null

  try {
    const value = JSON.parse(Buffer.from(encodedContext, 'base64url').toString('utf8')) as DashboardContext
    if (!value?.user?.id || !value.user.email || !Array.isArray(value.environments)) return null
    return value
  } catch {
    return null
  }
}

export const sessionCookieNames = { token: tokenCookie, context: contextCookie }
export function createSignedContext(token: string, context: unknown) {
  const encoded = Buffer.from(JSON.stringify(context)).toString('base64url')
  return `${encoded}.${signContext(token, encoded).toString('base64url')}`
}
