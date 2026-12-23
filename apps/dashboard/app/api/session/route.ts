import { NextRequest, NextResponse } from 'next/server'
import { sessionCookieNames } from '@/lib/session'

export async function DELETE(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ success: false, message: 'Request origin could not be verified.' }, { status: 403 })
  }

  const response = NextResponse.json({ success: true })
  const secure = process.env.NODE_ENV === 'production'
  for (const name of Object.values(sessionCookieNames)) {
    response.cookies.set(name, '', { httpOnly: true, secure, sameSite: 'strict', path: '/', maxAge: 0 })
  }
  return response
}
