const base = import.meta.env.BASE_URL

export const appUrl = path => base + path.replace(/^\//,'')
export const appRoute = pathname => pathname.slice(base.length - 1).replace(/\/$/,'')
