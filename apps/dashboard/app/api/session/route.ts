import { NextRequest, NextResponse } from 'next/server'
import { sessionCookieNames } from '@/lib/session'
import { hasTrustedRequestOrigin } from '@/lib/request-origin'

export async function DELETE(request: NextRequest) {
  if (!hasTrustedRequestOrigin(request)) {
    return NextResponse.json({ success: false, message: 'Request origin could not be verified.' }, { status: 403 })
  }

  const response = NextResponse.json({ success: true })
  const secure = process.env.NODE_ENV === 'production'
  for (const name of Object.values(sessionCookieNames)) {
    response.cookies.set(name, '', { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 0 })
  }
  return response
}
